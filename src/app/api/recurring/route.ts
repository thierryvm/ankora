import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2, todayBrusselsIso, toMonthlyAmount } from "@/lib/budget";
import {
  assertOwnedAccounts,
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
} from "@/lib/db";
import { apiErrorResponse, runOnce } from "@/lib/db-transaction";
import {
  changeMonthlyFund,
  lockRecurringItem,
  markPaid,
  toggleMonthPaid,
  undoMarkPaid,
} from "./_db";
import { advanceDueDate } from "./dates";

const currentMonth = () => todayBrusselsIso().slice(0, 7);

const LoanEndMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .nullable()
  .optional();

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
  loan_end_month: LoanEndMonthSchema,
  tracked_only: z.boolean().optional(),
  category: z.string().max(60).optional().default("Autre"),
  tax_category: z.string().nullable().optional(),
  notes: z.string().max(300).optional().default(""),
}).refine((b) => !b.tracked_only || (b.kind === "fixed_bill" && b.loan_end_month), {
  message: "Un crédit suivi doit avoir une dernière mensualité.",
});

const PatchRecurringSchema = z.object({
  id: z.string().uuid(),
  action: z
    .enum([
      "update",
      "fund_month",
      "unfund_month",
      "mark_paid",
      "undo_mark_paid",
      "toggle_month_paid",
    ])
    .optional()
    .default("update"),
  year_month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  /** State wanted by the user; without it, the month is simply switched. */
  paid: z.boolean().optional(),
  expected_due_date: z.string().nullable().optional(),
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
  loan_end_month: LoanEndMonthSchema,
  tracked_only: z.boolean().optional(),
  category: z.string().max(60).optional(),
  tax_category: z.string().nullable().optional(),
  active: z.boolean().optional(),
  notes: z.string().max(300).optional(),
}).refine((b) => !b.tracked_only || b.loan_end_month, {
  message: "Un crédit suivi doit avoir une dernière mensualité.",
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = CreateRecurringSchema.parse(await request.json());

    if (auth.isDb) {
      if (
        !(await assertOwnedAccounts(auth.user.id, [body.account_id, body.provision_account_id]))
      ) {
        return NextResponse.json({ error: "Compte associé introuvable." }, { status: 404 });
      }
      const values = [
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
        body.kind === "fixed_bill" ? body.loan_end_month ?? null : null,
        body.tracked_only ?? false,
        body.kind === "fixed_bill" && body.loan_end_month ? currentMonth() : null,
      ];
      await runOnce(request, auth.user.id, (client) =>
        client.query(
          `INSERT INTO recurring_items
            (user_id, title, kind, amount, frequency, account_id, provision_account_id, provisioned_so_far, due_day, next_due_date, category, tax_category, notes, loan_end_month, tracked_only, loan_followed_from)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          values
        )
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
        loan_end_month: body.kind === "fixed_bill" ? body.loan_end_month ?? null : null,
        loan_followed_from:
          body.kind === "fixed_bill" && body.loan_end_month ? currentMonth() : null,
        tracked_only: body.tracked_only ?? false,
        category: body.category,
        tax_category: body.tax_category ?? null,
        paid_months: [],
        active: true,
        notes: body.notes,
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de création du flux");
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = PatchRecurringSchema.parse(await request.json());

    if (auth.isDb) {
      const uid = auth.user.id;
      if (body.account_id && !(await assertOwnedAccounts(uid, [body.account_id]))) {
        return NextResponse.json({ error: "Compte associé introuvable." }, { status: 404 });
      }
      const meta = await runOnce(request, uid, async (client) => {
        const item = await lockRecurringItem(client, uid, body.id);
        if (body.action === "toggle_month_paid" && body.year_month) {
          return toggleMonthPaid(client, uid, item, {
            yearMonth: body.year_month,
            syncBalance: body.sync_balance,
            paid: body.paid,
          });
        }
        if (body.action === "mark_paid") {
          return markPaid(client, uid, item, body.expected_due_date);
        }
        if (body.action === "undo_mark_paid") {
          await undoMarkPaid(client, uid, item, {
            provisioned: body.restore_provisioned,
            dueDate: body.restore_due_date,
            transactionId: body.undo_transaction_id,
          });
          return null;
        }
        if (body.action === "fund_month" || body.action === "unfund_month") {
          await changeMonthlyFund(client, uid, item, body.action === "fund_month" ? 1 : -1);
          return null;
        }
        await client.query(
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
               notes = COALESCE($11, notes),
               loan_end_month = CASE WHEN $14 THEN $15 ELSE loan_end_month END,
               loan_followed_from = CASE
                 WHEN NOT $14 THEN loan_followed_from
                 WHEN $15::text IS NULL THEN NULL
                 ELSE COALESCE(loan_followed_from, $17)
               END,
               tracked_only = CASE WHEN kind = 'fixed_bill' THEN COALESCE($16, tracked_only) ELSE FALSE END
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
            body.loan_end_month !== undefined && item.kind === "fixed_bill",
            body.loan_end_month ?? null,
            body.tracked_only ?? null,
            currentMonth(),
          ]
        );
        return null;
      });
      const payload = await loadBootstrapData(uid);
      return NextResponse.json(meta ? { ...payload, lastActionMeta: meta } : payload);
    } else {
      const store = getMemoryStore();
      const item = store.recurringItems.find((i) => i.id === body.id);
      if (item) {
        if (body.action === "toggle_month_paid" && body.year_month) {
          const exists = item.paid_months.includes(body.year_month);
          item.paid_months = exists
            ? item.paid_months.filter((m) => m !== body.year_month)
            : [...item.paid_months, body.year_month];
          if (
            body.sync_balance &&
            !item.tracked_only &&
            item.amount > 0 &&
            (item.kind === "fixed_bill" || item.kind === "income")
          ) {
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
          item.provisioned_so_far = round2(
            Math.min(item.amount, item.provisioned_so_far + monthly)
          );
        } else if (body.action === "unfund_month") {
          const monthly = toMonthlyAmount(item.amount, item.frequency);
          item.provisioned_so_far = round2(Math.max(0, item.provisioned_so_far - monthly));
        } else if (body.action === "mark_paid") {
          const prevProvisioned = item.provisioned_so_far;
          const prevDue = item.next_due_date;
          const txId = randomUUID();
          item.provisioned_so_far = 0;
          item.next_due_date = advanceDueDate(item.next_due_date, item.frequency);
          const acc = store.accounts.find(
            (a) => a.id === (item.account_id ?? item.provision_account_id)
          );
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
          const acc = store.accounts.find(
            (a) => a.id === (item.account_id ?? item.provision_account_id)
          );
          if (acc) acc.balance = round2(acc.balance + item.amount);
          if (body.undo_transaction_id) {
            store.transactions = store.transactions.filter(
              (t) => t.id !== body.undo_transaction_id
            );
          }
        } else {
          Object.assign(item, body);
          item.loan_followed_from = item.loan_end_month
            ? item.loan_followed_from ?? currentMonth()
            : null;
        }
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de mise à jour du flux");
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
    return apiErrorResponse(err, "Erreur de suppression");
  }
}
