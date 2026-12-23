import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2, todayBrusselsIso } from "@/lib/budget";
import {
  assertOwnedAccounts,
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
} from "@/lib/db";
import { apiErrorResponse, RequestRefused, runOnce } from "@/lib/db-transaction";

const PhaseInputSchema = z.object({
  label: z.string().min(1).max(100),
  monthly_amount: z.number().min(0),
  months_count: z.number().int().min(1),
  months_paid: z.number().int().min(0).optional().default(0),
  start_date: z.string().nullable().optional(),
  is_balloon_balance: z.boolean().optional().default(false),
});

const CreateCommitmentSchema = z.object({
  title: z.string().min(1).max(100),
  creditor: z.string().min(1).max(100),
  commitment_type: z.enum(["tax_plan", "loan", "installment"]),
  total_initial: z.number().min(0),
  remaining_balance: z.number().min(0),
  account_id: z.string().uuid().nullable().optional(),
  tax_category: z.string().nullable().optional(),
  renegotiable: z.boolean().optional().default(true),
  review_date: z.string().nullable().optional(),
  notes: z.string().max(400).optional().default(""),
  phases: z.array(PhaseInputSchema).min(1),
});

const PatchCommitmentSchema = z.object({
  id: z.string().uuid(),
  action: z.enum([
    "pay_installment",
    "unpay_installment",
    "renegotiate",
    "update",
    "toggle_month_paid",
  ]),
  year_month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  /** State wanted by the user; without it, the month is simply switched. */
  paid: z.boolean().optional(),
  expected_remaining_balance: z.number().min(0).optional(),
  payment_amount: z.number().positive().optional(),
  undo_transaction_id: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(100).optional(),
  creditor: z.string().min(1).max(100).optional(),
  total_initial: z.number().min(0).optional(),
  remaining_balance: z.number().min(0).optional(),
  review_date: z.string().nullable().optional(),
  notes: z.string().max(400).optional(),
  status: z.enum(["active", "paused", "completed"]).optional(),
  phases: z.array(PhaseInputSchema).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = CreateCommitmentSchema.parse(await request.json());

    if (auth.isDb) {
      if (!(await assertOwnedAccounts(auth.user.id, [body.account_id]))) {
        return NextResponse.json({ error: "Compte associé introuvable." }, { status: 404 });
      }
      const uid = auth.user.id;
      await runOnce(request, uid, async (client) => {
        const inserted = await client.query(
          `INSERT INTO commitments
          (user_id, title, creditor, commitment_type, total_initial, remaining_balance, account_id, tax_category, renegotiable, review_date, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id`,
          [
            uid,
            body.title,
            body.creditor,
            body.commitment_type,
            body.total_initial,
            body.remaining_balance,
            body.account_id ?? null,
            body.tax_category ?? null,
            body.renegotiable,
            body.review_date ?? null,
            body.notes,
          ]
        );
        const commitmentId = inserted.rows[0].id as string;
        for (let idx = 0; idx < body.phases.length; idx++) {
          const p = body.phases[idx];
          await client.query(
            `INSERT INTO commitment_phases
            (user_id, commitment_id, phase_order, label, monthly_amount, months_count, months_paid, start_date, is_balloon_balance)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              uid,
              commitmentId,
              idx + 1,
              p.label,
              p.monthly_amount,
              p.months_count,
              p.months_paid,
              p.start_date ?? null,
              p.is_balloon_balance,
            ]
          );
        }
      });
    } else {
      const store = getMemoryStore();
      const id = randomUUID();
      store.commitments.push({
        id,
        title: body.title,
        creditor: body.creditor,
        commitment_type: body.commitment_type,
        total_initial: body.total_initial,
        remaining_balance: body.remaining_balance,
        account_id: body.account_id ?? null,
        tax_category: body.tax_category ?? null,
        renegotiable: body.renegotiable,
        review_date: body.review_date ?? null,
        status: "active",
        paid_months: [],
        notes: body.notes,
        phases: body.phases.map((p, idx) => ({
          id: randomUUID(),
          commitment_id: id,
          phase_order: idx + 1,
          label: p.label,
          monthly_amount: p.monthly_amount,
          months_count: p.months_count,
          months_paid: p.months_paid,
          start_date: p.start_date ?? null,
          is_balloon_balance: p.is_balloon_balance,
        })),
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de création d'engagement");
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = PatchCommitmentSchema.parse(await request.json());

    if (auth.isDb) {
      const uid = auth.user.id;
      const meta = await runOnce(request, uid, async (client) => {
        // Locked, so that two taps at the same moment run one after the other.
        const cRes = await client.query(
          "SELECT * FROM commitments WHERE id = $1 AND user_id = $2 FOR UPDATE",
          [body.id, uid]
        );
        const commitment = cRes.rows[0];
        if (!commitment) throw new RequestRefused(404, "Engagement introuvable");

        if (body.action === "toggle_month_paid" && body.year_month) {
          const current: string[] = Array.isArray(commitment.paid_months)
            ? commitment.paid_months
            : [];
          const exists = current.includes(body.year_month);
          if (body.paid === exists) return null;
          const updated = exists
            ? current.filter((m) => m !== body.year_month)
            : [...current, body.year_month];
          await client.query(
            "UPDATE commitments SET paid_months = $1 WHERE id = $2 AND user_id = $3",
            [updated, body.id, uid]
          );
        } else if (body.action === "pay_installment") {
          // The app sends the balance it was showing: if it moved on, this payment is already saved.
          if (
            body.expected_remaining_balance !== undefined &&
            round2(body.expected_remaining_balance) !== round2(Number(commitment.remaining_balance))
          ) {
            return null;
          }
          let paidAmount = 0;
          let createdTxId: string | null = null;
          const phasesRes = await client.query(
            "SELECT * FROM commitment_phases WHERE commitment_id = $1 AND user_id = $2 ORDER BY phase_order ASC",
            [body.id, uid]
          );
          const activePhase = phasesRes.rows.find(
            (p) => Number(p.months_paid) < Number(p.months_count)
          );
          paidAmount = round2(
            body.payment_amount ?? (activePhase ? Number(activePhase.monthly_amount) : 0)
          );
          const nextRemaining = round2(
            Math.max(0, Number(commitment.remaining_balance) - paidAmount)
          );
          const nextStatus = nextRemaining <= 0 ? "completed" : commitment.status;
          const todayIso = todayBrusselsIso();
          const currentYm = todayIso.slice(0, 7);
          const curPaidMonths: string[] = Array.isArray(commitment.paid_months)
            ? commitment.paid_months
            : [];
          const nextPaidMonths = curPaidMonths.includes(currentYm)
            ? curPaidMonths
            : [...curPaidMonths, currentYm];

          await client.query(
            "UPDATE commitments SET remaining_balance = $1, status = $2, paid_months = $3 WHERE id = $4 AND user_id = $5",
            [nextRemaining, nextStatus, nextPaidMonths, body.id, uid]
          );

          if (activePhase) {
            await client.query(
              "UPDATE commitment_phases SET months_paid = LEAST(months_count, months_paid + 1) WHERE id = $1 AND user_id = $2",
              [activePhase.id, uid]
            );
          }

          if (commitment.account_id && paidAmount > 0) {
            await client.query(
              "UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND user_id = $3",
              [paidAmount, commitment.account_id, uid]
            );
          }

          const totalInstallments = phasesRes.rows.reduce((s, p) => s + Number(p.months_count), 0);
          const paidBefore = phasesRes.rows.reduce((s, p) => s + Number(p.months_paid), 0);
          const nextInstallmentNumber = Math.min(totalInstallments || 1, paidBefore + 1);

          if (paidAmount > 0) {
            const todayYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
            const txIns = await client.query(
              `INSERT INTO transactions (user_id, title, amount, kind, account_id, category, tax_category, tax_year, occurred_on, notes)
               VALUES ($1, $2, $3, 'expense', $4, 'Engagements & Crédits', $5, $6, $7, $8)
               RETURNING id`,
              [
                uid,
                totalInstallments > 0
                  ? `${commitment.title} — Échéance ${nextInstallmentNumber}/${totalInstallments}`
                  : `${commitment.title} — ${commitment.creditor}`,
                paidAmount,
                commitment.account_id,
                commitment.tax_category,
                todayYear,
                todayIso,
                "Mensualité enregistrée depuis Ankora",
              ]
            );
            createdTxId = txIns.rows[0]?.id ?? null;
          }
          return {
            type: "pay_installment",
            commitmentId: body.id,
            title: commitment.title,
            paidAmount,
            createdTransactionId: createdTxId,
          };
        } else if (body.action === "unpay_installment") {
          if (body.undo_transaction_id) {
            // The payment is undone together with its transaction, so only once.
            const removed = await client.query(
              "DELETE FROM transactions WHERE id = $1 AND user_id = $2",
              [body.undo_transaction_id, uid]
            );
            if (removed.rowCount === 0) return null;
          }
          const phasesRes = await client.query(
            "SELECT * FROM commitment_phases WHERE commitment_id = $1 AND user_id = $2 ORDER BY phase_order DESC",
            [body.id, uid]
          );
          const lastPaidPhase = phasesRes.rows.find((p) => Number(p.months_paid) > 0);
          const refundAmount = round2(
            body.payment_amount ?? (lastPaidPhase ? Number(lastPaidPhase.monthly_amount) : 0)
          );
          const nextRemaining = round2(
            Math.min(
              Number(commitment.total_initial),
              Number(commitment.remaining_balance) + refundAmount
            )
          );
          const currentYm = todayBrusselsIso().slice(0, 7);
          const curPaidMonths: string[] = Array.isArray(commitment.paid_months)
            ? commitment.paid_months
            : [];
          const nextPaidMonths = curPaidMonths.filter((m) => m !== currentYm);

          await client.query(
            "UPDATE commitments SET remaining_balance = $1, status = 'active', paid_months = $2 WHERE id = $3 AND user_id = $4",
            [nextRemaining, nextPaidMonths, body.id, uid]
          );
          if (lastPaidPhase) {
            await client.query(
              "UPDATE commitment_phases SET months_paid = GREATEST(0, months_paid - 1) WHERE id = $1 AND user_id = $2",
              [lastPaidPhase.id, uid]
            );
          }
          if (commitment.account_id && refundAmount > 0) {
            await client.query(
              "UPDATE accounts SET balance = balance + $1 WHERE id = $2 AND user_id = $3",
              [refundAmount, commitment.account_id, uid]
            );
          }
          if (!body.undo_transaction_id && refundAmount > 0) {
            await client.query(
              `DELETE FROM transactions
               WHERE id = (
                 SELECT id FROM transactions
                 WHERE user_id = $1 AND title LIKE $2 AND amount = $3
                 ORDER BY created_at DESC, id DESC
                 LIMIT 1
               )`,
              [uid, `${commitment.title}%`, refundAmount]
            );
          }
        } else if (body.action === "renegotiate" && body.phases && body.phases.length > 0) {
          const nextRemaining = body.remaining_balance ?? Number(commitment.remaining_balance);
          await client.query(
            `UPDATE commitments
           SET remaining_balance = $1,
               review_date = $2,
               notes = COALESCE($3, notes),
               status = $4
           WHERE id = $5 AND user_id = $6`,
            [
              nextRemaining,
              body.review_date ?? null,
              body.notes ?? null,
              nextRemaining <= 0 ? "completed" : "active",
              body.id,
              uid,
            ]
          );

          await client.query(
            "DELETE FROM commitment_phases WHERE commitment_id = $1 AND user_id = $2",
            [body.id, uid]
          );
          for (let idx = 0; idx < body.phases.length; idx++) {
            const p = body.phases[idx];
            await client.query(
              `INSERT INTO commitment_phases
              (user_id, commitment_id, phase_order, label, monthly_amount, months_count, months_paid, start_date, is_balloon_balance)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [
                uid,
                body.id,
                idx + 1,
                p.label,
                p.monthly_amount,
                p.months_count,
                p.months_paid,
                p.start_date ?? null,
                p.is_balloon_balance,
              ]
            );
          }
        } else {
          await client.query(
            `UPDATE commitments
           SET title = COALESCE($1, title),
               creditor = COALESCE($2, creditor),
               total_initial = COALESCE($3, total_initial),
               remaining_balance = COALESCE($4, remaining_balance),
               review_date = $5,
               notes = COALESCE($6, notes),
               status = COALESCE($7, status)
           WHERE id = $8 AND user_id = $9`,
            [
              body.title ?? null,
              body.creditor ?? null,
              body.total_initial ?? null,
              body.remaining_balance ?? null,
              body.review_date === undefined ? commitment.review_date : body.review_date,
              body.notes ?? null,
              body.status ?? null,
              body.id,
              uid,
            ]
          );
        }
        return null;
      });
      const payload = await loadBootstrapData(uid);
      return NextResponse.json(meta ? { ...payload, lastActionMeta: meta } : payload);
    } else {
      const store = getMemoryStore();
      const commitment = store.commitments.find((c) => c.id === body.id);
      if (commitment) {
        if (body.action === "toggle_month_paid" && body.year_month) {
          const exists = commitment.paid_months.includes(body.year_month);
          commitment.paid_months = exists
            ? commitment.paid_months.filter((m) => m !== body.year_month)
            : [...commitment.paid_months, body.year_month];
        } else if (body.action === "pay_installment") {
          const activePhase = commitment.phases.find((p) => p.months_paid < p.months_count);
          const paidAmount = round2(body.payment_amount ?? activePhase?.monthly_amount ?? 0);
          commitment.remaining_balance = round2(
            Math.max(0, commitment.remaining_balance - paidAmount)
          );
          if (commitment.remaining_balance <= 0) commitment.status = "completed";
          const currentYm = todayBrusselsIso().slice(0, 7);
          if (!commitment.paid_months.includes(currentYm)) {
            commitment.paid_months = [...commitment.paid_months, currentYm];
          }
          if (activePhase)
            activePhase.months_paid = Math.min(
              activePhase.months_count,
              activePhase.months_paid + 1
            );
          const acc = store.accounts.find((a) => a.id === commitment.account_id);
          if (acc && paidAmount > 0) acc.balance = round2(acc.balance - paidAmount);
          const txId = randomUUID();
          if (paidAmount > 0) {
            store.transactions.unshift({
              id: txId,
              title: `${commitment.title} — Mensualité`,
              amount: paidAmount,
              kind: "expense",
              account_id: commitment.account_id,
              to_account_id: null,
              category: "Engagements & Crédits",
              tax_category: commitment.tax_category,
              tax_year: new Date().getFullYear(),
              receipt_label: null,
              occurred_on: todayBrusselsIso(),
              is_provision_transfer: false,
              notes: "Mensualité enregistrée depuis Ankora",
            });
          }
          const payload = await loadBootstrapData(auth.user.id);
          return NextResponse.json({
            ...payload,
            lastActionMeta: {
              type: "pay_installment",
              commitmentId: body.id,
              title: commitment.title,
              paidAmount,
              createdTransactionId: txId,
            },
          });
        } else if (body.action === "unpay_installment") {
          const lastPaidPhase = [...commitment.phases]
            .sort((a, b) => b.phase_order - a.phase_order)
            .find((p) => p.months_paid > 0);
          const refundAmount = round2(body.payment_amount ?? lastPaidPhase?.monthly_amount ?? 0);
          commitment.remaining_balance = round2(
            Math.min(commitment.total_initial, commitment.remaining_balance + refundAmount)
          );
          commitment.status = "active";
          const currentYm = todayBrusselsIso().slice(0, 7);
          commitment.paid_months = commitment.paid_months.filter((m) => m !== currentYm);
          if (lastPaidPhase) lastPaidPhase.months_paid = Math.max(0, lastPaidPhase.months_paid - 1);
          const acc = store.accounts.find((a) => a.id === commitment.account_id);
          if (acc && refundAmount > 0) acc.balance = round2(acc.balance + refundAmount);
          if (body.undo_transaction_id) {
            store.transactions = store.transactions.filter(
              (t) => t.id !== body.undo_transaction_id
            );
          }
        } else if (body.action === "renegotiate" && body.phases && body.phases.length > 0) {
          commitment.remaining_balance = body.remaining_balance ?? commitment.remaining_balance;
          commitment.review_date = body.review_date ?? commitment.review_date;
          if (body.notes !== undefined) commitment.notes = body.notes;
          commitment.status = commitment.remaining_balance <= 0 ? "completed" : "active";
          commitment.phases = body.phases.map((p, idx) => ({
            id: randomUUID(),
            commitment_id: commitment.id,
            phase_order: idx + 1,
            label: p.label,
            monthly_amount: p.monthly_amount,
            months_count: p.months_count,
            months_paid: p.months_paid,
            start_date: p.start_date ?? null,
            is_balloon_balance: p.is_balloon_balance,
          }));
        } else {
          if (body.title !== undefined) commitment.title = body.title;
          if (body.creditor !== undefined) commitment.creditor = body.creditor;
          if (body.total_initial !== undefined) commitment.total_initial = body.total_initial;
          if (body.remaining_balance !== undefined)
            commitment.remaining_balance = body.remaining_balance;
          if (body.review_date !== undefined) commitment.review_date = body.review_date;
          if (body.notes !== undefined) commitment.notes = body.notes;
          if (body.status !== undefined) commitment.status = body.status;
        }
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de mise à jour de l'engagement");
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
      const res = await getPool().query("DELETE FROM commitments WHERE id = $1 AND user_id = $2", [
        id,
        auth.user.id,
      ]);
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Engagement introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      store.commitments = store.commitments.filter((c) => c.id !== id);
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return apiErrorResponse(err, "Erreur de suppression");
  }
}
