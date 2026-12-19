import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { FREQUENCY_DIVISOR, round2, todayBrusselsIso, toMonthlyAmount } from "@/lib/budget";
import {
  assertOwnedAccounts,
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
  safeApiErrorMessage,
} from "@/lib/db";
import type { Frequency } from "@/lib/types";

const CreateRecurringSchema = z.object({
  title: z.string().min(1).max(100),
  kind: z.enum(["income", "fixed_bill", "smoothed_provision"]),
  amount: z.number().min(0),
  frequency: z.enum(["monthly", "quarterly", "semiannual", "annual"]),
  account_id: z.string().uuid().nullable().optional(),
  provision_account_id: z.string().uuid().nullable().optional(),
  provisioned_so_far: z.number().min(0).optional().default(0),
  due_day: z.number().int().min(1).max(31).optional().default(1),
  next_due_date: z.string().nullable().optional(),
  category: z.string().max(60).optional().default("Autre"),
  tax_category: z.string().nullable().optional(),
  notes: z.string().max(300).optional().default(""),
});

const PatchRecurringSchema = z.object({
  id: z.string().uuid(),
  action: z
    .enum(["update", "fund_month", "unfund_month", "mark_paid", "undo_mark_paid", "toggle_month_paid"])
    .optional()
    .default("update"),
  year_month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  sync_balance: z.boolean().optional().default(false),
  restore_provisioned: z.number().min(0).optional(),
  restore_due_date: z.string().nullable().optional(),
  undo_transaction_id: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(100).optional(),
  amount: z.number().min(0).optional(),
  frequency: z.enum(["monthly", "quarterly", "semiannual", "annual"]).optional(),
  account_id: z.string().uuid().nullable().optional(),
  due_day: z.number().int().min(1).max(31).optional(),
  provisioned_so_far: z.number().min(0).optional(),
  next_due_date: z.string().nullable().optional(),
  category: z.string().max(60).optional(),
  tax_category: z.string().nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().max(300).optional(),
});

function normalizeIsoDate(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return null;
}

function advanceDueDate(isoDate: string | null, frequency: Frequency): string {
  const baseStr = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : todayBrusselsIso();
  const [y, m, d] = baseStr.split("-").map(Number);
  const step = FREQUENCY_DIVISOR[frequency] ?? 12;
  const totalMonths = m - 1 + step;
  const targetY = y + Math.floor(totalMonths / 12);
  const targetM = (totalMonths % 12) + 1;
  const maxDay = new Date(targetY, targetM, 0).getDate();
  const targetD = Math.min(d, maxDay);
  return `${targetY}-${String(targetM).padStart(2, "0")}-${String(targetD).padStart(2, "0")}`;
}

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = CreateRecurringSchema.parse(await request.json());

    if (auth.isDb) {
      if (!(await assertOwnedAccounts(auth.user.id, [body.account_id, body.provision_account_id]))) {
        return NextResponse.json({ error: "Compte associé introuvable." }, { status: 404 });
      }
      await getPool().query(
        `INSERT INTO recurring_items
          (user_id, title, kind, amount, frequency, account_id, provision_account_id, provisioned_so_far, due_day, next_due_date, category, tax_category, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          auth.user.id,
          body.title,
          body.kind,
          body.amount,
          body.frequency,
          body.account_id ?? null,
          body.provision_account_id ?? null,
          body.provisioned_so_far,
          body.due_day,
          body.next_due_date ?? null,
          body.category,
          body.tax_category ?? null,
          body.notes,
        ]
      );
    } else {
      const store = getMemoryStore();
      store.recurringItems.push({
        id: randomUUID(),
        title: body.title,
        kind: body.kind,
        amount: body.amount,
        frequency: body.frequency,
        account_id: body.account_id ?? null,
        provision_account_id: body.provision_account_id ?? null,
        provisioned_so_far: body.provisioned_so_far,
        due_day: body.due_day,
        next_due_date: body.next_due_date ?? null,
        category: body.category,
        tax_category: body.tax_category ?? null,
        paid_months: [],
        active: true,
        notes: body.notes,
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de création du flux") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = PatchRecurringSchema.parse(await request.json());

    if (auth.isDb) {
      const pool = getPool();
      const uid = auth.user.id;
      const res = await pool.query(
        "SELECT * FROM recurring_items WHERE id = $1 AND user_id = $2",
        [body.id, uid]
      );
      const item = res.rows[0];
      if (!item) {
        return NextResponse.json({ error: "Élément introuvable" }, { status: 404 });
      }

      if (body.action === "toggle_month_paid" && body.year_month) {
        const current: string[] = Array.isArray(item.paid_months) ? item.paid_months : [];
        const exists = current.includes(body.year_month);
        const updated = exists
          ? current.filter((m) => m !== body.year_month)
          : [...current, body.year_month];
        const itemAmount = round2(Number(item.amount));
        const shouldSync =
          Boolean(body.sync_balance) &&
          itemAmount > 0 &&
          (item.kind === "fixed_bill" || item.kind === "income");

        if (!shouldSync) {
          await pool.query(
            "UPDATE recurring_items SET paid_months = $1 WHERE id = $2 AND user_id = $3",
            [updated, body.id, uid]
          );
          const payload = await loadBootstrapData(uid);
          return NextResponse.json({
            ...payload,
            lastActionMeta: {
              type: "toggle_month_paid",
              title: item.title,
              amount: itemAmount,
              paid: !exists,
              balanceSynced: false,
              alreadyInTransactions: false,
            },
          });
        }

        const txKind = item.kind === "income" ? "income" : "expense";
        const pointageNote =
          item.kind === "income"
            ? `Pointage rentrée · ${body.year_month}`
            : `Pointage facture mensuelle · ${body.year_month}`;
        const client = await pool.connect();
        let balanceSynced = false;
        let alreadyInTransactions = false;
        let syncedAccountName: string | null = null;
        try {
          await client.query("BEGIN");
          await client.query(
            "UPDATE recurring_items SET paid_months = $1 WHERE id = $2 AND user_id = $3",
            [updated, body.id, uid]
          );

          let targetAccId: string | null = item.account_id ?? null;
          if (!targetAccId) {
            const mainRes = await client.query(
              "SELECT id, name FROM accounts WHERE user_id = $1 AND role = 'main' ORDER BY created_at ASC LIMIT 1",
              [uid]
            );
            targetAccId = mainRes.rows[0]?.id ?? null;
            syncedAccountName = mainRes.rows[0]?.name ?? null;
          } else {
            const accRes = await client.query(
              "SELECT name FROM accounts WHERE id = $1 AND user_id = $2",
              [targetAccId, uid]
            );
            syncedAccountName = accRes.rows[0]?.name ?? null;
          }

          if (!exists) {
            // Garde anti-doublon : si une écriture identique (même mois, même sens, même montant) existe déjà (ex. import CSV), ne pas re-débiter !
            const dupRes = await client.query(
              `SELECT id FROM transactions
               WHERE user_id = $1
                 AND kind = $2
                 AND TO_CHAR(occurred_on, 'YYYY-MM') = $3
                 AND ABS(amount - $4) < 0.01
                 AND ($5::uuid IS NULL OR account_id = $5::uuid OR LOWER(title) = LOWER($6))
               LIMIT 1`,
              [uid, txKind, body.year_month, itemAmount, targetAccId, item.title]
            );
            if (dupRes.rows.length > 0) {
              alreadyInTransactions = true;
            } else if (targetAccId) {
              const todayIso = todayBrusselsIso();
              const occurredOn = todayIso.startsWith(body.year_month)
                ? todayIso
                : `${body.year_month}-${String(Math.min(28, Math.max(1, Number(item.due_day) || 1))).padStart(2, "0")}`;
              const delta = txKind === "income" ? itemAmount : -itemAmount;
              await client.query(
                "UPDATE accounts SET balance = balance + $1 WHERE id = $2 AND user_id = $3",
                [delta, targetAccId, uid]
              );
              await client.query(
                `INSERT INTO transactions (user_id, title, amount, kind, account_id, category, tax_category, occurred_on, notes)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                  uid,
                  item.title,
                  itemAmount,
                  txKind,
                  targetAccId,
                  item.category || "Facture",
                  item.tax_category ?? null,
                  occurredOn,
                  pointageNote,
                ]
              );
              balanceSynced = true;
            }
          } else {
            // Dépointage : annuler uniquement l'écriture créée automatiquement par le pointage
            const prevTx = await client.query(
              `SELECT id, account_id, amount, kind FROM transactions
               WHERE user_id = $1
                 AND notes = $2
                 AND LOWER(title) = LOWER($3)
                 AND ABS(amount - $4) < 0.01
               ORDER BY created_at DESC LIMIT 1`,
              [uid, pointageNote, item.title, itemAmount]
            );
            if (prevTx.rows.length > 0) {
              const row = prevTx.rows[0];
              await client.query("DELETE FROM transactions WHERE id = $1 AND user_id = $2", [row.id, uid]);
              if (row.account_id) {
                const reverseDelta = row.kind === "income" ? -Number(row.amount) : Number(row.amount);
                await client.query(
                  "UPDATE accounts SET balance = balance + $1 WHERE id = $2 AND user_id = $3",
                  [reverseDelta, row.account_id, uid]
                );
              }
              balanceSynced = true;
            }
          }
          await client.query("COMMIT");
        } catch (txErr) {
          await client.query("ROLLBACK");
          throw txErr;
        } finally {
          client.release();
        }
        const payload = await loadBootstrapData(uid);
        return NextResponse.json({
          ...payload,
          lastActionMeta: {
            type: "toggle_month_paid",
            title: item.title,
            amount: itemAmount,
            paid: !exists,
            balanceSynced,
            alreadyInTransactions,
            accountName: syncedAccountName,
          },
        });
      } else if (body.action === "fund_month") {
        const monthly = toMonthlyAmount(Number(item.amount), item.frequency as Frequency);
        const nextVal = round2(Math.min(Number(item.amount), Number(item.provisioned_so_far) + monthly));
        await pool.query(
          "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
          [nextVal, body.id, uid]
        );
      } else if (body.action === "unfund_month") {
        const monthly = toMonthlyAmount(Number(item.amount), item.frequency as Frequency);
        const nextVal = round2(Math.max(0, Number(item.provisioned_so_far) - monthly));
        await pool.query(
          "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
          [nextVal, body.id, uid]
        );
      } else if (body.action === "mark_paid") {
        const prevDue = normalizeIsoDate(item.next_due_date);
        const prevProvisioned = Number(item.provisioned_so_far);
        const nextDate = advanceDueDate(prevDue, item.frequency as Frequency);
        const targetAccId = item.account_id ?? item.provision_account_id;
        const todayIso = todayBrusselsIso();
        const client = await pool.connect();
        let createdTxId: string | null = null;
        try {
          await client.query("BEGIN");
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = 0, next_due_date = $1 WHERE id = $2 AND user_id = $3",
            [nextDate, body.id, uid]
          );
          if (targetAccId) {
            await client.query(
              "UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND user_id = $3",
              [Number(item.amount), targetAccId, uid]
            );
          }
          const txIns = await client.query(
            `INSERT INTO transactions (user_id, title, amount, kind, account_id, category, tax_category, occurred_on, notes)
             VALUES ($1, $2, $3, 'expense', $4, $5, $6, $7, 'Paiement échéance lissée')
             RETURNING id`,
            [
              uid,
              item.title,
              Number(item.amount),
              targetAccId,
              item.category,
              item.tax_category,
              todayIso,
            ]
          );
          createdTxId = txIns.rows[0]?.id ?? null;
          await client.query("COMMIT");
        } catch (txErr) {
          await client.query("ROLLBACK");
          throw txErr;
        } finally {
          client.release();
        }
        const payload = await loadBootstrapData(uid);
        return NextResponse.json({
          ...payload,
          lastActionMeta: {
            type: "mark_paid",
            itemId: body.id,
            title: item.title,
            previousProvisioned: prevProvisioned,
            previousDueDate: prevDue,
            createdTransactionId: createdTxId,
          },
        });
      } else if (body.action === "undo_mark_paid") {
        const targetAccId = item.account_id ?? item.provision_account_id;
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query(
            "UPDATE recurring_items SET provisioned_so_far = $1, next_due_date = $2 WHERE id = $3 AND user_id = $4",
            [body.restore_provisioned ?? 0, normalizeIsoDate(body.restore_due_date), body.id, uid]
          );
          if (targetAccId) {
            await client.query(
              "UPDATE accounts SET balance = balance + $1 WHERE id = $2 AND user_id = $3",
              [Number(item.amount), targetAccId, uid]
            );
          }
          if (body.undo_transaction_id) {
            await client.query(
              "DELETE FROM transactions WHERE id = $1 AND user_id = $2",
              [body.undo_transaction_id, uid]
            );
          }
          await client.query("COMMIT");
        } catch (txErr) {
          await client.query("ROLLBACK");
          throw txErr;
        } finally {
          client.release();
        }
      } else {
        if (body.account_id && !(await assertOwnedAccounts(uid, [body.account_id]))) {
          return NextResponse.json({ error: "Compte associé introuvable." }, { status: 404 });
        }
        await pool.query(
          `UPDATE recurring_items
           SET title = COALESCE($1, title),
               amount = COALESCE($2, amount),
               frequency = COALESCE($3, frequency),
               account_id = $4,
               due_day = COALESCE($5, due_day),
               provisioned_so_far = COALESCE($6, provisioned_so_far),
               next_due_date = $7,
               category = COALESCE($8, category),
               tax_category = $9,
               active = COALESCE($10, active),
               notes = COALESCE($11, notes)
           WHERE id = $12 AND user_id = $13`,
          [
            body.title ?? null,
            body.amount ?? null,
            body.frequency ?? null,
            body.account_id === undefined ? item.account_id : body.account_id,
            body.due_day ?? null,
            body.provisioned_so_far ?? null,
            body.next_due_date === undefined ? item.next_due_date : body.next_due_date,
            body.category ?? null,
            body.tax_category === undefined ? item.tax_category : body.tax_category,
            body.active ?? null,
            body.notes ?? null,
            body.id,
            uid,
          ]
        );
      }
    } else {
      const store = getMemoryStore();
      const item = store.recurringItems.find((i) => i.id === body.id);
      if (item) {
        if (body.action === "toggle_month_paid" && body.year_month) {
          const exists = item.paid_months.includes(body.year_month);
          item.paid_months = exists
            ? item.paid_months.filter((m) => m !== body.year_month)
            : [...item.paid_months, body.year_month];
          if (body.sync_balance && item.amount > 0 && (item.kind === "fixed_bill" || item.kind === "income")) {
            const txKind = item.kind === "income" ? "income" : "expense";
            const pointageNote =
              item.kind === "income"
                ? `Pointage rentrée · ${body.year_month}`
                : `Pointage facture mensuelle · ${body.year_month}`;
            const targetAcc =
              store.accounts.find((a) => a.id === item.account_id) ??
              store.accounts.find((a) => a.role === "main");
            if (!exists && targetAcc) {
              const dup = store.transactions.find(
                (t) =>
                  t.kind === txKind &&
                  t.occurred_on.startsWith(body.year_month!) &&
                  Math.abs(t.amount - item.amount) < 0.01
              );
              if (!dup) {
                targetAcc.balance = round2(
                  targetAcc.balance + (txKind === "income" ? item.amount : -item.amount)
                );
                store.transactions.unshift({
                  id: randomUUID(),
                  title: item.title,
                  amount: item.amount,
                  kind: txKind,
                  account_id: targetAcc.id,
                  to_account_id: null,
                  category: item.category || "Facture",
                  tax_category: item.tax_category ?? null,
                  tax_year: Number(body.year_month.slice(0, 4)),
                  receipt_label: null,
                  occurred_on: todayBrusselsIso(),
                  is_provision_transfer: false,
                  notes: pointageNote,
                });
              }
            } else if (exists) {
              const idx = store.transactions.findIndex(
                (t) =>
                  t.notes === pointageNote &&
                  t.title.toLowerCase() === item.title.toLowerCase() &&
                  Math.abs(t.amount - item.amount) < 0.01
              );
              if (idx >= 0) {
                const [removed] = store.transactions.splice(idx, 1);
                const acc = store.accounts.find((a) => a.id === removed.account_id);
                if (acc) {
                  acc.balance = round2(
                    acc.balance + (removed.kind === "income" ? -removed.amount : removed.amount)
                  );
                }
              }
            }
          }
        } else if (body.action === "fund_month") {
          const monthly = toMonthlyAmount(item.amount, item.frequency);
          item.provisioned_so_far = round2(Math.min(item.amount, item.provisioned_so_far + monthly));
        } else if (body.action === "unfund_month") {
          const monthly = toMonthlyAmount(item.amount, item.frequency);
          item.provisioned_so_far = round2(Math.max(0, item.provisioned_so_far - monthly));
        } else if (body.action === "mark_paid") {
          const prevProvisioned = item.provisioned_so_far;
          const prevDue = item.next_due_date;
          const txId = randomUUID();
          item.provisioned_so_far = 0;
          item.next_due_date = advanceDueDate(item.next_due_date, item.frequency);
          const acc = store.accounts.find((a) => a.id === (item.account_id ?? item.provision_account_id));
          if (acc) acc.balance = round2(acc.balance - item.amount);
          store.transactions.unshift({
            id: txId,
            title: item.title,
            amount: item.amount,
            kind: "expense",
            account_id: item.account_id ?? item.provision_account_id,
            to_account_id: null,
            category: item.category,
            tax_category: item.tax_category,
            tax_year: new Date().getFullYear(),
            receipt_label: null,
            occurred_on: todayBrusselsIso(),
            is_provision_transfer: false,
            notes: "Paiement échéance lissée",
          });
          const payload = await loadBootstrapData(auth.user.id);
          return NextResponse.json({
            ...payload,
            lastActionMeta: {
              type: "mark_paid",
              itemId: body.id,
              title: item.title,
              previousProvisioned: prevProvisioned,
              previousDueDate: prevDue,
              createdTransactionId: txId,
            },
          });
        } else if (body.action === "undo_mark_paid") {
          item.provisioned_so_far = body.restore_provisioned ?? 0;
          item.next_due_date = body.restore_due_date ?? item.next_due_date;
          const acc = store.accounts.find((a) => a.id === (item.account_id ?? item.provision_account_id));
          if (acc) acc.balance = round2(acc.balance + item.amount);
          if (body.undo_transaction_id) {
            store.transactions = store.transactions.filter((t) => t.id !== body.undo_transaction_id);
          }
        } else {
          Object.assign(item, body);
        }
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de mise à jour du flux") },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
    }

    if (auth.isDb) {
      const res = await getPool().query(
        "DELETE FROM recurring_items WHERE id = $1 AND user_id = $2",
        [id, auth.user.id]
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Élément introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      store.recurringItems = store.recurringItems.filter((i) => i.id !== id);
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de suppression") },
      { status: 400 }
    );
  }
}
