import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { round2 } from "@/lib/budget";
import {
  ensureFeatureTables,
  getMemoryStore,
  getPool,
  isDatabaseReady,
  loadBootstrapData,
} from "@/lib/db";

const CreateGoalSchema = z.object({
  title: z.string().min(1).max(80),
  target_amount: z.number().positive().max(10000000),
  current_amount: z.number().min(0).max(10000000).optional().default(0),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  icon: z.string().min(1).max(8).optional().default("🎯"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#5eead4"),
  notes: z.string().max(240).optional().default(""),
});

const PatchGoalSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["update", "contribute"]).optional().default("update"),
  delta: z.number().min(-1000000).max(1000000).optional(),
  title: z.string().min(1).max(80).optional(),
  target_amount: z.number().positive().max(10000000).optional(),
  current_amount: z.number().min(0).max(10000000).optional(),
  target_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  icon: z.string().min(1).max(8).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  notes: z.string().max(240).optional(),
});

export async function POST(request: Request) {
  try {
    const body = CreateGoalSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO savings_goals (title, target_amount, current_amount, target_date, icon, color, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          body.title.trim(),
          body.target_amount,
          body.current_amount,
          body.target_date ?? null,
          body.icon,
          body.color,
          body.notes,
        ]
      );
    } else {
      const store = getMemoryStore();
      store.savingsGoals.push({
        id: randomUUID(),
        title: body.title.trim(),
        target_amount: body.target_amount,
        current_amount: body.current_amount,
        target_date: body.target_date ?? null,
        icon: body.icon,
        color: body.color,
        notes: body.notes,
      });
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de création du projet d'épargne" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = PatchGoalSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      const pool = getPool();
      if (body.action === "contribute" && body.delta !== undefined) {
        await pool.query(
          `UPDATE savings_goals
           SET current_amount = GREATEST(0, current_amount + $1)
           WHERE id = $2`,
          [body.delta, body.id]
        );
      } else {
        await pool.query(
          `UPDATE savings_goals
           SET title = COALESCE($1, title),
               target_amount = COALESCE($2, target_amount),
               current_amount = COALESCE($3, current_amount),
               target_date = CASE WHEN $4::text IS NULL THEN target_date ELSE NULLIF($4::text, '')::date END,
               icon = COALESCE($5, icon),
               color = COALESCE($6, color),
               notes = COALESCE($7, notes)
           WHERE id = $8`,
          [
            body.title?.trim() ?? null,
            body.target_amount ?? null,
            body.current_amount ?? null,
            body.target_date === undefined ? null : body.target_date ?? "",
            body.icon ?? null,
            body.color ?? null,
            body.notes ?? null,
            body.id,
          ]
        );
      }
    } else {
      const store = getMemoryStore();
      const goal = store.savingsGoals.find((g) => g.id === body.id);
      if (goal) {
        if (body.action === "contribute" && body.delta !== undefined) {
          goal.current_amount = round2(Math.max(0, goal.current_amount + body.delta));
        } else {
          if (body.title !== undefined) goal.title = body.title.trim();
          if (body.target_amount !== undefined) goal.target_amount = body.target_amount;
          if (body.current_amount !== undefined) goal.current_amount = body.current_amount;
          if (body.target_date !== undefined) goal.target_date = body.target_date;
          if (body.icon !== undefined) goal.icon = body.icon;
          if (body.color !== undefined) goal.color = body.color;
          if (body.notes !== undefined) goal.notes = body.notes;
        }
      }
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour du projet" },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
    }

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query("DELETE FROM savings_goals WHERE id = $1", [id]);
    } else {
      const store = getMemoryStore();
      store.savingsGoals = store.savingsGoals.filter((g) => g.id !== id);
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression du projet" },
      { status: 400 }
    );
  }
}
