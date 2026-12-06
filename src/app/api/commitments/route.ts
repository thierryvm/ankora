import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2, todayBrusselsIso } from "@/lib/budget";
import { getMemoryStore, getPool, isDatabaseReady, loadBootstrapData } from "@/lib/db";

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
  action: z.enum(["pay_installment", "unpay_installment", "renegotiate", "update", "toggle_month_paid"]),
  year_month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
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
    const body = CreateCommitmentSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      const pool = getPool();
      const inserted = await pool.query(
        `INSERT INTO commitments
          (title, creditor, commitment_type, total_initial, remaining_balance, account_id, tax_category, renegotiable, review_date, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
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
        await pool.query(
          `INSERT INTO commitment_phases
            (commitment_id, phase_order, label, monthly_amount, months_count, months_paid, start_date, is_balloon_balance)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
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

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de création d'engagement" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = PatchCommitmentSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      const pool = getPool();
      const cRes = await pool.query("SELECT * FROM commitments WHERE id = $1", [body.id]);
      const commitment = cRes.rows[0];
      if (!commitment) {
        return NextResponse.json({ error: "Engagement introuvable" }, { status: 404 });
      }

      if (body.action === "toggle_month_paid" && body.year_month) {
        const current: string[] = Array.isArray(commitment.paid_months) ? commitment.paid_months : [];
        const exists = current.includes(body.year_month);
        const updated = exists
          ? current.filter((m) => m !== body.year_month)
          : [...current, body.year_month];
        await pool.query("UPDATE commitments SET paid_months = $1 WHERE id = $2", [
          updated,
          body.id,
        ]);
      } else if (body.action === "pay_installment") {
        const phasesRes = await pool.query(
          "SELECT * FROM commitment_phases WHERE commitment_id = $1 ORDER BY phase_order ASC",
          [body.id]
        );
        const activePhase = phasesRes.rows.find((p) => Number(p.months_paid) < Number(p.months_count));
        const paidAmount = round2(
          body.payment_amount ?? (activePhase ? Number(activePhase.monthly_amount) : 0)
        );
        const nextRemaining = round2(Math.max(0, Number(commitment.remaining_balance) - paidAmount));
        const nextStatus = nextRemaining <= 0 ? "completed" : commitment.status;

        await pool.query(
          "UPDATE commitments SET remaining_balance = $1, status = $2 WHERE id = $3",
          [nextRemaining, nextStatus, body.id]
        );

        if (activePhase) {
          await pool.query(
            "UPDATE commitment_phases SET months_paid = LEAST(months_count, months_paid + 1) WHERE id = $1",
            [activePhase.id]
          );
        }

        if (commitment.account_id && paidAmount > 0) {
          await pool.query("UPDATE accounts SET balance = balance - $1 WHERE id = $2", [
            paidAmount,
            commitment.account_id,
          ]);
        }

        const totalInstallments = phasesRes.rows.reduce((s, p) => s + Number(p.months_count), 0);
        const paidBefore = phasesRes.rows.reduce((s, p) => s + Number(p.months_paid), 0);
        const nextInstallmentNumber = Math.min(totalInstallments || 1, paidBefore + 1);

        let createdTxId: string | null = null;
        if (paidAmount > 0) {
          const todayIso = todayBrusselsIso();
          const todayYear = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
          const txIns = await pool.query(
            `INSERT INTO transactions (title, amount, kind, account_id, category, tax_category, tax_year, occurred_on, notes)
             VALUES ($1, $2, 'expense', $3, 'Engagements & Crédits', $4, $5, $6, $7)
             RETURNING id`,
            [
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
        const payload = await loadBootstrapData();
        return NextResponse.json({
          ...payload,
          lastActionMeta: {
            type: "pay_installment",
            commitmentId: body.id,
            title: commitment.title,
            paidAmount,
            createdTransactionId: createdTxId,
          },
        });
      } else if (body.action === "unpay_installment") {
        const phasesRes = await pool.query(
          "SELECT * FROM commitment_phases WHERE commitment_id = $1 ORDER BY phase_order DESC",
          [body.id]
        );
        const lastPaidPhase = phasesRes.rows.find((p) => Number(p.months_paid) > 0);
        const refundAmount = round2(
          body.payment_amount ?? (lastPaidPhase ? Number(lastPaidPhase.monthly_amount) : 0)
        );
        const nextRemaining = round2(
          Math.min(Number(commitment.total_initial), Number(commitment.remaining_balance) + refundAmount)
        );
        await pool.query(
          "UPDATE commitments SET remaining_balance = $1, status = 'active' WHERE id = $2",
          [nextRemaining, body.id]
        );
        if (lastPaidPhase) {
          await pool.query(
            "UPDATE commitment_phases SET months_paid = GREATEST(0, months_paid - 1) WHERE id = $1",
            [lastPaidPhase.id]
          );
        }
        if (commitment.account_id && refundAmount > 0) {
          await pool.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2", [
            refundAmount,
            commitment.account_id,
          ]);
        }
        if (body.undo_transaction_id) {
          await pool.query("DELETE FROM transactions WHERE id = $1", [body.undo_transaction_id]);
        } else if (refundAmount > 0) {
          await pool.query(
            `DELETE FROM transactions
             WHERE id = (
               SELECT id FROM transactions
               WHERE title LIKE $1 AND amount = $2
               ORDER BY created_at DESC, id DESC
               LIMIT 1
             )`,
            [`${commitment.title}%`, refundAmount]
          );
        }
      } else if (body.action === "renegotiate" && body.phases && body.phases.length > 0) {
        const nextRemaining = body.remaining_balance ?? Number(commitment.remaining_balance);
        await pool.query(
          `UPDATE commitments
           SET remaining_balance = $1,
               review_date = $2,
               notes = COALESCE($3, notes),
               status = CASE WHEN $1 <= 0 THEN 'completed' ELSE 'active' END
           WHERE id = $4`,
          [nextRemaining, body.review_date ?? null, body.notes ?? null, body.id]
        );

        await pool.query("DELETE FROM commitment_phases WHERE commitment_id = $1", [body.id]);
        for (let idx = 0; idx < body.phases.length; idx++) {
          const p = body.phases[idx];
          await pool.query(
            `INSERT INTO commitment_phases
              (commitment_id, phase_order, label, monthly_amount, months_count, months_paid, start_date, is_balloon_balance)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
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
        await pool.query(
          `UPDATE commitments
           SET title = COALESCE($1, title),
               creditor = COALESCE($2, creditor),
               total_initial = COALESCE($3, total_initial),
               remaining_balance = COALESCE($4, remaining_balance),
               review_date = $5,
               notes = COALESCE($6, notes),
               status = COALESCE($7, status)
           WHERE id = $8`,
          [
            body.title ?? null,
            body.creditor ?? null,
            body.total_initial ?? null,
            body.remaining_balance ?? null,
            body.review_date === undefined ? commitment.review_date : body.review_date,
            body.notes ?? null,
            body.status ?? null,
            body.id,
          ]
        );
      }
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
          commitment.remaining_balance = round2(Math.max(0, commitment.remaining_balance - paidAmount));
          if (commitment.remaining_balance <= 0) commitment.status = "completed";
          if (activePhase) activePhase.months_paid = Math.min(activePhase.months_count, activePhase.months_paid + 1);
          const acc = store.accounts.find((a) => a.id === commitment.account_id);
          if (acc) acc.balance = round2(acc.balance - paidAmount);
          const totalInstallments = commitment.phases.reduce((s, p) => s + p.months_count, 0);
          const paidAfter = commitment.phases.reduce((s, p) => s + p.months_paid, 0);
          const createdTxId = paidAmount > 0 ? randomUUID() : null;
          if (paidAmount > 0 && createdTxId) {
            store.transactions.unshift({
              id: createdTxId,
              title:
                totalInstallments > 0
                  ? `${commitment.title} — Échéance ${paidAfter}/${totalInstallments}`
                  : `${commitment.title} — ${commitment.creditor}`,
              amount: paidAmount,
              kind: "expense",
              account_id: commitment.account_id,
              to_account_id: null,
              category: "Engagements & Crédits",
              tax_category: commitment.tax_category,
              tax_year: new Date().getFullYear(),
              receipt_label: null,
              occurred_on: new Date().toISOString().slice(0, 10),
              is_provision_transfer: false,
              notes: "Mensualité enregistrée depuis Ankora",
            });
          }
          const payload = await loadBootstrapData();
          return NextResponse.json({
            ...payload,
            lastActionMeta: {
              type: "pay_installment",
              commitmentId: body.id,
              title: commitment.title,
              paidAmount,
              createdTransactionId: createdTxId,
            },
          });
        } else if (body.action === "unpay_installment") {
          const lastPaidPhase = [...commitment.phases].reverse().find((p) => p.months_paid > 0);
          const refund = round2(body.payment_amount ?? lastPaidPhase?.monthly_amount ?? 0);
          commitment.remaining_balance = round2(
            Math.min(commitment.total_initial, commitment.remaining_balance + refund)
          );
          commitment.status = "active";
          if (lastPaidPhase) lastPaidPhase.months_paid = Math.max(0, lastPaidPhase.months_paid - 1);
          const acc = store.accounts.find((a) => a.id === commitment.account_id);
          if (acc) acc.balance = round2(acc.balance + refund);
          if (body.undo_transaction_id) {
            store.transactions = store.transactions.filter((t) => t.id !== body.undo_transaction_id);
          } else if (refund > 0) {
            const matchIdx = store.transactions.findIndex(
              (t) => t.title.startsWith(commitment.title) && t.amount === refund
            );
            if (matchIdx >= 0) {
              store.transactions.splice(matchIdx, 1);
            }
          }
        } else if (body.action === "renegotiate" && body.phases) {
          if (body.remaining_balance !== undefined) commitment.remaining_balance = body.remaining_balance;
          if (body.review_date !== undefined) commitment.review_date = body.review_date;
          if (body.notes !== undefined) commitment.notes = body.notes;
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
          if (body.remaining_balance !== undefined) commitment.remaining_balance = body.remaining_balance;
          if (body.review_date !== undefined) commitment.review_date = body.review_date;
          if (body.notes !== undefined) commitment.notes = body.notes;
          if (body.status !== undefined) commitment.status = body.status;
        }
      }
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour de l'engagement" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID manquant" }, { status: 400 });
    }

    if (await isDatabaseReady()) {
      await getPool().query("DELETE FROM commitments WHERE id = $1", [id]);
    } else {
      const store = getMemoryStore();
      store.commitments = store.commitments.filter((c) => c.id !== id);
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression" },
      { status: 400 }
    );
  }
}
