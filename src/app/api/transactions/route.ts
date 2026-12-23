import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2, todayBrusselsIso, toMonthlyAmount } from "@/lib/budget";
import { assertOwnedAccounts, getMemoryStore, loadBootstrapData, requireApiUser } from "@/lib/db";
import { apiErrorResponse, applyMovement, RequestRefused, runOnce } from "@/lib/db-transaction";
import { planStatementImport } from "@/lib/statement-import";
import { isWithinUndoWindow, UNDO_EXPIRED_MESSAGE } from "@/lib/transfer-undo";
import type { Frequency } from "@/lib/types";
import { importStatement } from "./_import";

const SingleTxSchema = z.object({
  title: z.string().min(1).max(120),
  amount: z.number().positive(),
  kind: z.enum(["income", "expense", "transfer"]),
  account_id: z.string().uuid().nullable().optional(),
  to_account_id: z.string().uuid().nullable().optional(),
  category: z.string().max(60).optional().default("Vie courante"),
  tax_category: z.string().nullable().optional(),
  tax_year: z.number().int().min(2020).max(2040).optional(),
  receipt_label: z.string().max(120).nullable().optional(),
  occurred_on: z.string().optional(),
  is_provision_transfer: z.boolean().optional().default(false),
  fund_all_provisions: z.boolean().optional().default(false),
  fund_provision_ids: z.array(z.string().uuid()).max(50).optional(),
  repatriate_provision_id: z.string().uuid().nullable().optional(),
  repatriate_provision_ids: z.array(z.string().uuid()).max(50).optional(),
  skip_balance_update: z.boolean().optional().default(false),
  notes: z.string().max(300).optional().default(""),
});

function hasNoBalanceSyncFlag(notes: string | null | undefined): boolean {
  const n = String(notes ?? "").toLowerCase();
  return (
    n.includes("soldes inchang") ||
    n.includes("soldes et jauges inchang") ||
    n.includes("déjà inclus dans les soldes") ||
    n.includes("deja inclus dans les soldes")
  );
}

function hasNoGaugeSyncFlag(notes: string | null | undefined): boolean {
  const n = String(notes ?? "").toLowerCase();
  return n.includes("soldes et jauges inchang") || n.includes("jauges inchang");
}

const BulkImportSchema = z.object({
  bulk: z.literal(true),
  account_id: z.string().uuid().nullable().optional(),
  update_balance: z.boolean().optional().default(true),
  source: z.enum(["csv", "pdf"]).optional().default("csv"),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        amount: z.number().finite().positive().max(10_000_000),
        kind: z.enum(["income", "expense"]),
        occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        category: z.string().trim().max(60).optional().default("Import relevé"),
      })
    )
    .min(1)
    .max(500),
});

const PatchTxSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(120).optional(),
  amount: z.number().positive().max(10000000).optional(),
  kind: z.enum(["income", "expense", "transfer"]).optional(),
  account_id: z.string().uuid().nullable().optional(),
  to_account_id: z.string().uuid().nullable().optional(),
  category: z.string().max(60).optional(),
  tax_category: z.string().nullable().optional(),
  receipt_label: z.string().max(120).nullable().optional(),
  occurred_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().max(300).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const uid = auth.user.id;
    const raw = await request.json();

    if (raw && raw.bulk === true) {
      const bulk = BulkImportSchema.parse(raw);
      let importedCount = 0;
      let skippedDuplicates = 0;

      if (auth.isDb) {
        const result = await runOnce(request, uid, (client) => importStatement(client, uid, bulk));
        importedCount = result?.importedCount ?? 0;
        skippedDuplicates = result?.skippedDuplicates ?? 0;
      } else {
        const store = getMemoryStore();
        const acc = store.accounts.find((a) => a.id === bulk.account_id);
        const plan = planStatementImport(bulk.items, store.transactions, {
          accountId: bulk.account_id ?? null,
          hasCashAccount: false,
        });
        importedCount = plan.planned.length;
        skippedDuplicates = plan.skippedDuplicates;
        for (const item of plan.planned) {
          store.transactions.unshift({
            id: randomUUID(),
            title: item.title,
            amount: item.amount,
            kind: item.kind,
            account_id: bulk.account_id ?? null,
            to_account_id: null,
            category: item.category,
            tax_category: null,
            tax_year: Number(item.occurred_on.slice(0, 4)),
            receipt_label: null,
            occurred_on: item.occurred_on,
            is_provision_transfer: false,
            notes: bulk.source === "pdf" ? "Import relevé PDF" : "Import relevé CSV",
          });
          if (acc && bulk.update_balance) {
            acc.balance = round2(
              acc.balance + (item.kind === "income" ? item.amount : -item.amount)
            );
          }
        }
      }
      const payload = await loadBootstrapData(uid);
      return NextResponse.json({
        ...payload,
        lastActionMeta: {
          type: "csv_imported",
          importedCount,
          skippedDuplicates,
        },
      });
    }

    const body = SingleTxSchema.parse(raw);
    if (body.kind === "transfer") {
      if (!body.account_id || !body.to_account_id) {
        return NextResponse.json(
          { error: "Un virement nécessite un compte source et un compte destination." },
          { status: 400 }
        );
      }
      if (body.account_id === body.to_account_id) {
        return NextResponse.json(
          { error: "Le compte source et le compte destination doivent être différents." },
          { status: 400 }
        );
      }
    }
    const occurredOn = body.occurred_on || todayBrusselsIso();
    const taxYear = body.tax_year ?? (Number(occurredOn.slice(0, 4)) || new Date().getFullYear());
    let createdTxId: string | null = null;
    let repatriatedDeducted = 0;
    const repatriatedSnapshots: Array<{ id: string; previousProvisioned: number }> = [];

    if (auth.isDb) {
      if (!(await assertOwnedAccounts(uid, [body.account_id, body.to_account_id]))) {
        return NextResponse.json({ error: "Compte cible introuvable." }, { status: 404 });
      }
      const accounts = {
        account_id: body.account_id ?? null,
        to_account_id: body.to_account_id ?? null,
      };
      await runOnce(request, uid, async (client) => {
        const inserted = await client.query(
          `INSERT INTO transactions
            (user_id, title, amount, kind, account_id, to_account_id, category, tax_category, tax_year, receipt_label, occurred_on, is_provision_transfer, notes, balance_applied)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           RETURNING id`,
          [
            uid,
            body.title,
            body.amount,
            body.kind,
            body.account_id ?? null,
            body.to_account_id ?? null,
            body.category,
            body.tax_category ?? null,
            taxYear,
            body.receipt_label ?? null,
            occurredOn,
            body.is_provision_transfer,
            body.notes,
            !body.skip_balance_update,
          ]
        );
        createdTxId = inserted.rows[0]?.id ?? null;

        if (!body.skip_balance_update) {
          await applyMovement(client, uid, { ...body, ...accounts }, 1);
        }

        if (body.fund_all_provisions) {
          const provs = await client.query(
            "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE user_id = $1 AND kind = 'smoothed_provision' AND active = TRUE",
            [uid]
          );
          for (const p of provs.rows) {
            const monthly = toMonthlyAmount(Number(p.amount), p.frequency as Frequency);
            const nextVal = round2(
              Math.min(Number(p.amount), Number(p.provisioned_so_far) + monthly)
            );
            await client.query(
              "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
              [nextVal, p.id, uid]
            );
          }
        } else if (body.fund_provision_ids && body.fund_provision_ids.length > 0) {
          const provs = await client.query(
            "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE user_id = $1 AND kind = 'smoothed_provision' AND active = TRUE AND id = ANY($2::uuid[])",
            [uid, body.fund_provision_ids]
          );
          for (const p of provs.rows) {
            const monthly = toMonthlyAmount(Number(p.amount), p.frequency as Frequency);
            const nextVal = round2(
              Math.min(Number(p.amount), Number(p.provisioned_so_far) + monthly)
            );
            await client.query(
              "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
              [nextVal, p.id, uid]
            );
          }
        }
        if (body.repatriate_provision_id) {
          const provRes = await client.query(
            "SELECT provisioned_so_far FROM recurring_items WHERE id = $1 AND user_id = $2 AND kind = 'smoothed_provision'",
            [body.repatriate_provision_id, uid]
          );
          const curProv = Number(provRes.rows[0]?.provisioned_so_far ?? 0);
          repatriatedDeducted = round2(Math.min(curProv, body.amount));
          const nextProv = round2(Math.max(0, curProv - repatriatedDeducted));
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
            [nextProv, body.repatriate_provision_id, uid]
          );
        }
        if (body.repatriate_provision_ids && body.repatriate_provision_ids.length > 0) {
          const prevRes = await client.query(
            "SELECT id, provisioned_so_far FROM recurring_items WHERE user_id = $1 AND kind = 'smoothed_provision' AND id = ANY($2::uuid[])",
            [uid, body.repatriate_provision_ids]
          );
          for (const row of prevRes.rows) {
            repatriatedSnapshots.push({
              id: row.id,
              previousProvisioned: round2(Number(row.provisioned_so_far ?? 0)),
            });
          }
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = 0 WHERE user_id = $1 AND kind = 'smoothed_provision' AND id = ANY($2::uuid[])",
            [uid, body.repatriate_provision_ids]
          );
        }
      });
    } else {
      const store = getMemoryStore();
      createdTxId = randomUUID();
      store.transactions.unshift({
        id: createdTxId,
        title: body.title,
        amount: body.amount,
        kind: body.kind,
        account_id: body.account_id ?? null,
        to_account_id: body.to_account_id ?? null,
        category: body.category,
        tax_category: body.tax_category ?? null,
        tax_year: taxYear,
        receipt_label: body.receipt_label ?? null,
        occurred_on: occurredOn,
        is_provision_transfer: body.is_provision_transfer,
        notes: body.notes,
        created_at: new Date().toISOString(),
      });

      const fromAcc = store.accounts.find((a) => a.id === body.account_id);
      const toAcc = store.accounts.find((a) => a.id === body.to_account_id);
      if (!body.skip_balance_update) {
        if (body.kind === "income" && fromAcc) {
          fromAcc.balance = round2(fromAcc.balance + body.amount);
        } else if (body.kind === "expense" && fromAcc) {
          fromAcc.balance = round2(fromAcc.balance - body.amount);
        } else if (body.kind === "transfer") {
          if (fromAcc) fromAcc.balance = round2(fromAcc.balance - body.amount);
          if (toAcc) toAcc.balance = round2(toAcc.balance + body.amount);
        }
      }

      if (body.fund_all_provisions) {
        for (const item of store.recurringItems) {
          if (item.kind === "smoothed_provision" && item.active) {
            const monthly = toMonthlyAmount(item.amount, item.frequency);
            item.provisioned_so_far = round2(
              Math.min(item.amount, item.provisioned_so_far + monthly)
            );
          }
        }
      } else if (body.fund_provision_ids && body.fund_provision_ids.length > 0) {
        const idSet = new Set(body.fund_provision_ids);
        for (const item of store.recurringItems) {
          if (item.kind === "smoothed_provision" && item.active && idSet.has(item.id)) {
            const monthly = toMonthlyAmount(item.amount, item.frequency);
            item.provisioned_so_far = round2(
              Math.min(item.amount, item.provisioned_so_far + monthly)
            );
          }
        }
      }
      if (body.repatriate_provision_id) {
        const provItem = store.recurringItems.find(
          (i) => i.id === body.repatriate_provision_id && i.kind === "smoothed_provision"
        );
        if (provItem) {
          repatriatedDeducted = round2(Math.min(provItem.provisioned_so_far, body.amount));
          provItem.provisioned_so_far = round2(
            Math.max(0, provItem.provisioned_so_far - repatriatedDeducted)
          );
        }
      }
      if (body.repatriate_provision_ids && body.repatriate_provision_ids.length > 0) {
        const repSet = new Set(body.repatriate_provision_ids);
        for (const item of store.recurringItems) {
          if (item.kind === "smoothed_provision" && repSet.has(item.id)) {
            repatriatedSnapshots.push({
              id: item.id,
              previousProvisioned: round2(item.provisioned_so_far),
            });
            item.provisioned_so_far = 0;
          }
        }
      }
    }

    const payload = await loadBootstrapData(uid);
    return NextResponse.json({
      ...payload,
      lastActionMeta: {
        type: "transaction_created",
        transactionId: createdTxId,
        fundAllProvisions: body.fund_all_provisions,
        repatriateProvisionId: body.repatriate_provision_id ?? null,
        repatriatedDeducted,
        repatriatedSnapshots,
        skipBalanceUpdate: body.skip_balance_update,
      },
    });
  } catch (err) {
    return apiErrorResponse(err, "Erreur lors de l'enregistrement de l'opération");
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const uid = auth.user.id;
    const body = PatchTxSchema.parse(await request.json());

    if (auth.isDb) {
      if (!(await assertOwnedAccounts(uid, [body.account_id, body.to_account_id]))) {
        return NextResponse.json({ error: "Compte cible introuvable." }, { status: 404 });
      }
      await runOnce(request, uid, async (client) => {
        const existingRes = await client.query(
          "SELECT * FROM transactions WHERE id = $1 AND user_id = $2 FOR UPDATE",
          [body.id, uid]
        );
        const oldTx = existingRes.rows[0];
        if (!oldTx) throw new RequestRefused(404, "Opération introuvable");

        const nextKind = body.kind ?? oldTx.kind;
        const nextAmount = body.amount ?? Number(oldTx.amount);
        const nextAccountId = body.account_id !== undefined ? body.account_id : oldTx.account_id;
        const nextToAccountId =
          body.to_account_id !== undefined ? body.to_account_id : oldTx.to_account_id;
        const nextOccurredOn = body.occurred_on ?? String(oldTx.occurred_on).slice(0, 10);
        const nextTaxYear = Number(nextOccurredOn.slice(0, 4)) || Number(oldTx.tax_year);

        if (
          nextKind === "transfer" &&
          (!nextAccountId || !nextToAccountId || nextAccountId === nextToAccountId)
        ) {
          throw new RequestRefused(400, "Un virement nécessite deux comptes différents.");
        }

        if (oldTx.balance_applied) {
          await applyMovement(client, uid, { ...oldTx, amount: Number(oldTx.amount) }, -1);
        }

        await client.query(
          `UPDATE transactions
           SET title = $1,
               amount = $2,
               kind = $3,
               account_id = $4,
               to_account_id = $5,
               category = $6,
               tax_category = $7,
               tax_year = $8,
               receipt_label = $9,
               occurred_on = $10,
               notes = $11
           WHERE id = $12 AND user_id = $13`,
          [
            body.title?.trim() ?? oldTx.title,
            nextAmount,
            nextKind,
            nextAccountId,
            nextKind === "transfer" ? nextToAccountId : null,
            body.category ?? oldTx.category,
            body.tax_category !== undefined ? body.tax_category : oldTx.tax_category,
            nextTaxYear,
            body.receipt_label !== undefined ? body.receipt_label : oldTx.receipt_label,
            nextOccurredOn,
            body.notes !== undefined ? body.notes : oldTx.notes,
            body.id,
            uid,
          ]
        );

        if (oldTx.balance_applied) {
          const next = {
            kind: nextKind,
            amount: nextAmount,
            account_id: nextAccountId,
            to_account_id: nextToAccountId,
          };
          await applyMovement(client, uid, next, 1);
        }
      });
    } else {
      const store = getMemoryStore();
      const tx = store.transactions.find((t) => t.id === body.id);
      if (!tx) {
        return NextResponse.json({ error: "Opération introuvable" }, { status: 404 });
      }
      const oldFrom = store.accounts.find((a) => a.id === tx.account_id);
      const oldTo = store.accounts.find((a) => a.id === tx.to_account_id);
      if (!hasNoBalanceSyncFlag(tx.notes)) {
        if (tx.kind === "income" && oldFrom) oldFrom.balance = round2(oldFrom.balance - tx.amount);
        else if (tx.kind === "expense" && oldFrom)
          oldFrom.balance = round2(oldFrom.balance + tx.amount);
        else if (tx.kind === "transfer") {
          if (oldFrom) oldFrom.balance = round2(oldFrom.balance + tx.amount);
          if (oldTo) oldTo.balance = round2(oldTo.balance - tx.amount);
        }
      }

      if (body.title !== undefined) tx.title = body.title.trim();
      if (body.amount !== undefined) tx.amount = body.amount;
      if (body.kind !== undefined) tx.kind = body.kind;
      if (body.account_id !== undefined) tx.account_id = body.account_id;
      if (body.to_account_id !== undefined) {
        tx.to_account_id = tx.kind === "transfer" ? body.to_account_id : null;
      }
      if (body.category !== undefined) tx.category = body.category;
      if (body.tax_category !== undefined) tx.tax_category = body.tax_category;
      if (body.receipt_label !== undefined) tx.receipt_label = body.receipt_label;
      if (body.occurred_on !== undefined) {
        tx.occurred_on = body.occurred_on;
        tx.tax_year = Number(body.occurred_on.slice(0, 4)) || tx.tax_year;
      }
      if (body.notes !== undefined) tx.notes = body.notes;

      const newFrom = store.accounts.find((a) => a.id === tx.account_id);
      const newTo = store.accounts.find((a) => a.id === tx.to_account_id);
      if (!hasNoBalanceSyncFlag(tx.notes)) {
        if (tx.kind === "income" && newFrom) newFrom.balance = round2(newFrom.balance + tx.amount);
        else if (tx.kind === "expense" && newFrom)
          newFrom.balance = round2(newFrom.balance - tx.amount);
        else if (tx.kind === "transfer") {
          if (newFrom) newFrom.balance = round2(newFrom.balance - tx.amount);
          if (newTo) newTo.balance = round2(newTo.balance + tx.amount);
        }
      }
    }

    return NextResponse.json(await loadBootstrapData(uid));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de modification de l'opération");
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const uid = auth.user.id;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const unfundProvisions = searchParams.get("unfund") === "1";
    const repatId = searchParams.get("repat_id");
    const repatRestore = Number(searchParams.get("repat_restore") ?? "0");
    const rawFundIds = searchParams.get("fund_ids");
    const rawRepatRestores = searchParams.get("repat_restores");
    // Only the "Annuler" buttons send these. Deleting a line from the history has no time limit.
    const isUndo =
      searchParams.get("undo") === "1" || unfundProvisions || Boolean(repatId || rawRepatRestores);
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
    }
    if (repatId && !z.string().uuid().safeParse(repatId).success) {
      return NextResponse.json({ error: "Identifiant de provision invalide" }, { status: 400 });
    }
    const fundIdsFilter = rawFundIds
      ? rawFundIds
          .split(",")
          .map((s) => s.trim())
          .filter((s) => z.string().uuid().safeParse(s).success)
      : [];
    const repatRestoresList: Array<{ id: string; amount: number }> = rawRepatRestores
      ? rawRepatRestores
          .split(",")
          .map((pair) => {
            const [pid, amtStr] = pair.split(":");
            const amt = Number(amtStr);
            if (
              !pid ||
              !z.string().uuid().safeParse(pid).success ||
              !Number.isFinite(amt) ||
              amt <= 0
            ) {
              return null;
            }
            return { id: pid, amount: round2(amt) };
          })
          .filter((entry): entry is { id: string; amount: number } => entry !== null)
      : [];

    if (auth.isDb) {
      await runOnce(request, uid, async (client) => {
        const txRes = await client.query(
          "SELECT * FROM transactions WHERE id = $1 AND user_id = $2 FOR UPDATE",
          [id, uid]
        );
        const tx = txRes.rows[0];
        if (!tx) throw new RequestRefused(404, "Opération introuvable.");
        if (isUndo && !isWithinUndoWindow(tx.created_at)) {
          throw new RequestRefused(409, UNDO_EXPIRED_MESSAGE);
        }
        const skipGauge = hasNoGaugeSyncFlag(tx.notes);
        if (tx.balance_applied) {
          await applyMovement(client, uid, { ...tx, amount: Number(tx.amount) }, -1);
        }
        if ((unfundProvisions || tx.is_provision_transfer) && !skipGauge) {
          const provs =
            fundIdsFilter.length > 0
              ? await client.query(
                  "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE user_id = $1 AND kind = 'smoothed_provision' AND active = TRUE AND id = ANY($2::uuid[])",
                  [uid, fundIdsFilter]
                )
              : await client.query(
                  "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE user_id = $1 AND kind = 'smoothed_provision' AND active = TRUE",
                  [uid]
                );
          for (const p of provs.rows) {
            const monthly = toMonthlyAmount(Number(p.amount), p.frequency as Frequency);
            const nextVal = round2(Math.max(0, Number(p.provisioned_so_far) - monthly));
            await client.query(
              "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
              [nextVal, p.id, uid]
            );
          }
        }
        if (repatId && Number.isFinite(repatRestore) && repatRestore > 0) {
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = LEAST(amount, provisioned_so_far + $1) WHERE id = $2 AND user_id = $3",
            [repatRestore, repatId, uid]
          );
        }
        for (const r of repatRestoresList) {
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = LEAST(amount, $1) WHERE id = $2 AND user_id = $3",
            [r.amount, r.id, uid]
          );
        }
        await client.query("DELETE FROM transactions WHERE id = $1 AND user_id = $2", [id, uid]);
      });
    } else {
      const store = getMemoryStore();
      const tx = store.transactions.find((t) => t.id === id);
      if (tx && isUndo && !isWithinUndoWindow(tx.created_at)) {
        return NextResponse.json({ error: UNDO_EXPIRED_MESSAGE }, { status: 409 });
      }
      if (tx) {
        const fromAcc = store.accounts.find((a) => a.id === tx.account_id);
        const toAcc = store.accounts.find((a) => a.id === tx.to_account_id);
        const skipBal = hasNoBalanceSyncFlag(tx.notes);
        const skipGauge = hasNoGaugeSyncFlag(tx.notes);
        if (!skipBal) {
          if (tx.kind === "income" && fromAcc) {
            fromAcc.balance = round2(fromAcc.balance - tx.amount);
          } else if (tx.kind === "expense" && fromAcc) {
            fromAcc.balance = round2(fromAcc.balance + tx.amount);
          } else if (tx.kind === "transfer") {
            if (fromAcc) fromAcc.balance = round2(fromAcc.balance + tx.amount);
            if (toAcc) toAcc.balance = round2(toAcc.balance - tx.amount);
          }
        }
        if ((unfundProvisions || tx.is_provision_transfer) && !skipGauge) {
          const filterSet = fundIdsFilter.length > 0 ? new Set(fundIdsFilter) : null;
          for (const item of store.recurringItems) {
            if (
              item.kind === "smoothed_provision" &&
              item.active &&
              (!filterSet || filterSet.has(item.id))
            ) {
              const monthly = toMonthlyAmount(item.amount, item.frequency);
              item.provisioned_so_far = round2(Math.max(0, item.provisioned_so_far - monthly));
            }
          }
        }
        if (repatId && Number.isFinite(repatRestore) && repatRestore > 0) {
          const provItem = store.recurringItems.find((i) => i.id === repatId);
          if (provItem) {
            provItem.provisioned_so_far = round2(
              Math.min(provItem.amount, provItem.provisioned_so_far + repatRestore)
            );
          }
        }
        for (const r of repatRestoresList) {
          const provItem = store.recurringItems.find((i) => i.id === r.id);
          if (provItem) {
            provItem.provisioned_so_far = round2(Math.min(provItem.amount, r.amount));
          }
        }
        store.transactions = store.transactions.filter((t) => t.id !== id);
      }
    }

    return NextResponse.json(await loadBootstrapData(uid));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de suppression");
  }
}
