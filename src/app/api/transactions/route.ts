import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2, todayBrusselsIso, toMonthlyAmount } from "@/lib/budget";
import { getMemoryStore, getPool, isDatabaseReady, loadBootstrapData } from "@/lib/db";
import type { Frequency } from "@/lib/types";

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
  repatriate_provision_id: z.string().uuid().nullable().optional(),
  notes: z.string().max(300).optional().default(""),
});

const BulkImportSchema = z.object({
  bulk: z.literal(true),
  account_id: z.string().uuid().nullable().optional(),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        amount: z.number().positive(),
        kind: z.enum(["income", "expense"]),
        occurred_on: z.string(),
        category: z.string().optional().default("Import relevé"),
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

function normalizeTxKey(
  accountId: string | null,
  occurredOn: string,
  amount: number,
  kind: string,
  title: string
): string {
  return `${accountId ?? "none"}|${occurredOn}|${round2(amount).toFixed(2)}|${kind}|${title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")}`;
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();

    if (raw && raw.bulk === true) {
      const bulk = BulkImportSchema.parse(raw);
      let importedCount = 0;
      let skippedDuplicates = 0;

      if (await isDatabaseReady()) {
        const client = await getPool().connect();
        try {
          await client.query("BEGIN");
          const existingRes = await client.query(
            `SELECT account_id, occurred_on, amount, kind, title FROM transactions
             WHERE ($1::uuid IS NULL OR account_id = $1::uuid)`,
            [bulk.account_id ?? null]
          );
          const seenKeys = new Set<string>(
            existingRes.rows.map((r) =>
              normalizeTxKey(
                r.account_id,
                String(r.occurred_on).slice(0, 10),
                Number(r.amount),
                r.kind,
                r.title
              )
            )
          );

          for (const item of bulk.items) {
            const key = normalizeTxKey(
              bulk.account_id ?? null,
              item.occurred_on,
              item.amount,
              item.kind,
              item.title
            );
            if (seenKeys.has(key)) {
              skippedDuplicates += 1;
              continue;
            }
            seenKeys.add(key);

            const year = Number(item.occurred_on.slice(0, 4)) || new Date().getFullYear();
            await client.query(
              `INSERT INTO transactions (title, amount, kind, account_id, category, tax_year, occurred_on, notes)
               VALUES ($1,$2,$3,$4,$5,$6,$7,'Import relevé CSV')`,
              [item.title, item.amount, item.kind, bulk.account_id ?? null, item.category, year, item.occurred_on]
            );
            if (bulk.account_id) {
              const delta = item.kind === "income" ? item.amount : -item.amount;
              await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
                delta,
                bulk.account_id,
              ]);
            }
            importedCount += 1;
          }
          await client.query("COMMIT");
        } catch (bulkErr) {
          await client.query("ROLLBACK");
          throw bulkErr;
        } finally {
          client.release();
        }
      } else {
        const store = getMemoryStore();
        const acc = store.accounts.find((a) => a.id === bulk.account_id);
        const seenKeys = new Set<string>(
          store.transactions.map((t) =>
            normalizeTxKey(t.account_id, t.occurred_on, t.amount, t.kind, t.title)
          )
        );
        for (const item of bulk.items) {
          const key = normalizeTxKey(
            bulk.account_id ?? null,
            item.occurred_on,
            item.amount,
            item.kind,
            item.title
          );
          if (seenKeys.has(key)) {
            skippedDuplicates += 1;
            continue;
          }
          seenKeys.add(key);

          const year = Number(item.occurred_on.slice(0, 4)) || new Date().getFullYear();
          store.transactions.unshift({
            id: randomUUID(),
            title: item.title,
            amount: item.amount,
            kind: item.kind,
            account_id: bulk.account_id ?? null,
            to_account_id: null,
            category: item.category,
            tax_category: null,
            tax_year: year,
            receipt_label: null,
            occurred_on: item.occurred_on,
            is_provision_transfer: false,
            notes: "Import relevé CSV",
          });
          if (acc) {
            acc.balance = round2(acc.balance + (item.kind === "income" ? item.amount : -item.amount));
          }
          importedCount += 1;
        }
      }
      const payload = await loadBootstrapData();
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

    if (await isDatabaseReady()) {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        const inserted = await client.query(
          `INSERT INTO transactions
            (title, amount, kind, account_id, to_account_id, category, tax_category, tax_year, receipt_label, occurred_on, is_provision_transfer, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           RETURNING id`,
          [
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
          ]
        );
        createdTxId = inserted.rows[0]?.id ?? null;

        if (body.kind === "income" && body.account_id) {
          await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
            body.amount,
            body.account_id,
          ]);
        } else if (body.kind === "expense" && body.account_id) {
          await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
            body.amount,
            body.account_id,
          ]);
        } else if (body.kind === "transfer") {
          if (body.account_id) {
            await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
              body.amount,
              body.account_id,
            ]);
          }
          if (body.to_account_id) {
            await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
              body.amount,
              body.to_account_id,
            ]);
          }
        }

        if (body.fund_all_provisions) {
          const provs = await client.query(
            "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE kind = 'smoothed_provision' AND active = TRUE"
          );
          for (const p of provs.rows) {
            const monthly = toMonthlyAmount(Number(p.amount), p.frequency as Frequency);
            const nextVal = round2(Math.min(Number(p.amount), Number(p.provisioned_so_far) + monthly));
            await client.query("UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2", [
              nextVal,
              p.id,
            ]);
          }
        }
        if (body.repatriate_provision_id) {
          const provRes = await client.query(
            "SELECT provisioned_so_far FROM recurring_items WHERE id = $1 AND kind = 'smoothed_provision'",
            [body.repatriate_provision_id]
          );
          const curProv = Number(provRes.rows[0]?.provisioned_so_far ?? 0);
          repatriatedDeducted = round2(Math.min(curProv, body.amount));
          const nextProv = round2(Math.max(0, curProv - repatriatedDeducted));
          await client.query("UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2", [
            nextProv,
            body.repatriate_provision_id,
          ]);
        }
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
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
      });

      const fromAcc = store.accounts.find((a) => a.id === body.account_id);
      const toAcc = store.accounts.find((a) => a.id === body.to_account_id);
      if (body.kind === "income" && fromAcc) {
        fromAcc.balance = round2(fromAcc.balance + body.amount);
      } else if (body.kind === "expense" && fromAcc) {
        fromAcc.balance = round2(fromAcc.balance - body.amount);
      } else if (body.kind === "transfer") {
        if (fromAcc) fromAcc.balance = round2(fromAcc.balance - body.amount);
        if (toAcc) toAcc.balance = round2(toAcc.balance + body.amount);
      }

      if (body.fund_all_provisions) {
        for (const item of store.recurringItems) {
          if (item.kind === "smoothed_provision" && item.active) {
            const monthly = toMonthlyAmount(item.amount, item.frequency);
            item.provisioned_so_far = round2(Math.min(item.amount, item.provisioned_so_far + monthly));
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
    }

    const payload = await loadBootstrapData();
    return NextResponse.json({
      ...payload,
      lastActionMeta: {
        type: "transaction_created",
        transactionId: createdTxId,
        fundAllProvisions: body.fund_all_provisions,
        repatriateProvisionId: body.repatriate_provision_id ?? null,
        repatriatedDeducted,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'opération" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = PatchTxSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        const existingRes = await client.query("SELECT * FROM transactions WHERE id = $1", [
          body.id,
        ]);
        const oldTx = existingRes.rows[0];
        if (!oldTx) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Opération introuvable" }, { status: 404 });
        }

        const nextKind = body.kind ?? oldTx.kind;
        const nextAmount = body.amount ?? Number(oldTx.amount);
        const nextAccountId =
          body.account_id !== undefined ? body.account_id : oldTx.account_id;
        const nextToAccountId =
          body.to_account_id !== undefined ? body.to_account_id : oldTx.to_account_id;
        const nextOccurredOn = body.occurred_on ?? String(oldTx.occurred_on).slice(0, 10);
        const nextTaxYear = Number(nextOccurredOn.slice(0, 4)) || Number(oldTx.tax_year);

        if (nextKind === "transfer" && (!nextAccountId || !nextToAccountId || nextAccountId === nextToAccountId)) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: "Un virement nécessite deux comptes différents." },
            { status: 400 }
          );
        }

        // 1. Annuler l'impact de l'ancienne opération sur les soldes
        const oldAmt = Number(oldTx.amount);
        if (oldTx.kind === "income" && oldTx.account_id) {
          await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
            oldAmt,
            oldTx.account_id,
          ]);
        } else if (oldTx.kind === "expense" && oldTx.account_id) {
          await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
            oldAmt,
            oldTx.account_id,
          ]);
        } else if (oldTx.kind === "transfer") {
          if (oldTx.account_id) {
            await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
              oldAmt,
              oldTx.account_id,
            ]);
          }
          if (oldTx.to_account_id) {
            await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
              oldAmt,
              oldTx.to_account_id,
            ]);
          }
        }

        // 2. Mettre à jour l'opération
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
           WHERE id = $12`,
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
          ]
        );

        // 3. Appliquer le nouvel impact sur les soldes
        if (nextKind === "income" && nextAccountId) {
          await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
            nextAmount,
            nextAccountId,
          ]);
        } else if (nextKind === "expense" && nextAccountId) {
          await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
            nextAmount,
            nextAccountId,
          ]);
        } else if (nextKind === "transfer") {
          if (nextAccountId) {
            await client.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
              nextAmount,
              nextAccountId,
            ]);
          }
          if (nextToAccountId) {
            await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
              nextAmount,
              nextToAccountId,
            ]);
          }
        }

        await client.query("COMMIT");
      } catch (patchErr) {
        await client.query("ROLLBACK");
        throw patchErr;
      } finally {
        client.release();
      }
    } else {
      const store = getMemoryStore();
      const tx = store.transactions.find((t) => t.id === body.id);
      if (!tx) {
        return NextResponse.json({ error: "Opération introuvable" }, { status: 404 });
      }
      // Annuler ancien impact
      const oldFrom = store.accounts.find((a) => a.id === tx.account_id);
      const oldTo = store.accounts.find((a) => a.id === tx.to_account_id);
      if (tx.kind === "income" && oldFrom) oldFrom.balance = round2(oldFrom.balance - tx.amount);
      else if (tx.kind === "expense" && oldFrom) oldFrom.balance = round2(oldFrom.balance + tx.amount);
      else if (tx.kind === "transfer") {
        if (oldFrom) oldFrom.balance = round2(oldFrom.balance + tx.amount);
        if (oldTo) oldTo.balance = round2(oldTo.balance - tx.amount);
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

      // Appliquer nouvel impact
      const newFrom = store.accounts.find((a) => a.id === tx.account_id);
      const newTo = store.accounts.find((a) => a.id === tx.to_account_id);
      if (tx.kind === "income" && newFrom) newFrom.balance = round2(newFrom.balance + tx.amount);
      else if (tx.kind === "expense" && newFrom) newFrom.balance = round2(newFrom.balance - tx.amount);
      else if (tx.kind === "transfer") {
        if (newFrom) newFrom.balance = round2(newFrom.balance - tx.amount);
        if (newTo) newTo.balance = round2(newTo.balance + tx.amount);
      }
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de modification de l'opération" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const unfundProvisions = searchParams.get("unfund") === "1";
    const repatId = searchParams.get("repat_id");
    const repatRestore = Number(searchParams.get("repat_restore") ?? "0");
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 });
    }

    if (await isDatabaseReady()) {
      const pool = getPool();
      const txRes = await pool.query("SELECT * FROM transactions WHERE id = $1", [id]);
      const tx = txRes.rows[0];
      if (tx) {
        const amt = Number(tx.amount);
        if (tx.kind === "income" && tx.account_id) {
          await pool.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
            amt,
            tx.account_id,
          ]);
        } else if (tx.kind === "expense" && tx.account_id) {
          await pool.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
            amt,
            tx.account_id,
          ]);
        } else if (tx.kind === "transfer") {
          if (tx.account_id) {
            await pool.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
              amt,
              tx.account_id,
            ]);
          }
          if (tx.to_account_id) {
            await pool.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
              amt,
              tx.to_account_id,
            ]);
          }
        }
        if (unfundProvisions || tx.is_provision_transfer) {
          const provs = await pool.query(
            "SELECT id, amount, frequency, provisioned_so_far FROM recurring_items WHERE kind = 'smoothed_provision' AND active = TRUE"
          );
          for (const p of provs.rows) {
            const monthly = toMonthlyAmount(Number(p.amount), p.frequency as Frequency);
            const nextVal = round2(Math.max(0, Number(p.provisioned_so_far) - monthly));
            await pool.query("UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2", [
              nextVal,
              p.id,
            ]);
          }
        }
        if (repatId && Number.isFinite(repatRestore) && repatRestore > 0) {
          await pool.query(
            "UPDATE recurring_items SET provisioned_so_far = LEAST(amount, provisioned_so_far + $1) WHERE id = $2",
            [repatRestore, repatId]
          );
        }
        await pool.query("DELETE FROM transactions WHERE id = $1", [id]);
      }
    } else {
      const store = getMemoryStore();
      const tx = store.transactions.find((t) => t.id === id);
      if (tx) {
        const fromAcc = store.accounts.find((a) => a.id === tx.account_id);
        const toAcc = store.accounts.find((a) => a.id === tx.to_account_id);
        if (tx.kind === "income" && fromAcc) {
          fromAcc.balance = round2(fromAcc.balance - tx.amount);
        } else if (tx.kind === "expense" && fromAcc) {
          fromAcc.balance = round2(fromAcc.balance + tx.amount);
        } else if (tx.kind === "transfer") {
          if (fromAcc) fromAcc.balance = round2(fromAcc.balance + tx.amount);
          if (toAcc) toAcc.balance = round2(toAcc.balance - tx.amount);
        }
        if (unfundProvisions || tx.is_provision_transfer) {
          for (const item of store.recurringItems) {
            if (item.kind === "smoothed_provision" && item.active) {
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
        store.transactions = store.transactions.filter((t) => t.id !== id);
      }
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression" },
      { status: 400 }
    );
  }
}
