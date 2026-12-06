import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  ensureFeatureTables,
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
} from "@/lib/db";

const CreateBudgetSchema = z.object({
  category: z.string().min(1).max(60),
  monthly_limit: z.number().positive().max(100000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#5eead4"),
});

const PatchBudgetSchema = z.object({
  id: z.string().uuid(),
  category: z.string().min(1).max(60).optional(),
  monthly_limit: z.number().positive().max(100000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  active: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = CreateBudgetSchema.parse(await request.json());
    const cat = body.category.trim();

    if (auth.isDb) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO category_budgets (user_id, category, monthly_limit, color, active)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (user_id, category)
         DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit, color = EXCLUDED.color, active = TRUE`,
        [auth.user.id, cat, body.monthly_limit, body.color]
      );
    } else {
      const store = getMemoryStore();
      const existing = store.categoryBudgets.find(
        (b) => b.category.toLowerCase() === cat.toLowerCase()
      );
      if (existing) {
        existing.monthly_limit = body.monthly_limit;
        existing.color = body.color;
        existing.active = true;
      } else {
        store.categoryBudgets.push({
          id: randomUUID(),
          category: cat,
          monthly_limit: body.monthly_limit,
          color: body.color,
          active: true,
        });
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de création de l'enveloppe" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = PatchBudgetSchema.parse(await request.json());

    if (auth.isDb) {
      await ensureFeatureTables();
      const res = await getPool().query(
        `UPDATE category_budgets
         SET category = COALESCE($1, category),
             monthly_limit = COALESCE($2, monthly_limit),
             color = COALESCE($3, color),
             active = COALESCE($4, active)
         WHERE id = $5 AND user_id = $6`,
        [
          body.category?.trim() ?? null,
          body.monthly_limit ?? null,
          body.color ?? null,
          body.active ?? null,
          body.id,
          auth.user.id,
        ]
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Enveloppe introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      const target = store.categoryBudgets.find((b) => b.id === body.id);
      if (target) {
        if (body.category !== undefined) target.category = body.category.trim();
        if (body.monthly_limit !== undefined) target.monthly_limit = body.monthly_limit;
        if (body.color !== undefined) target.color = body.color;
        if (body.active !== undefined) target.active = body.active;
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour de l'enveloppe" },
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
      await ensureFeatureTables();
      const res = await getPool().query(
        "DELETE FROM category_budgets WHERE id = $1 AND user_id = $2",
        [id, auth.user.id]
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Enveloppe introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      store.categoryBudgets = store.categoryBudgets.filter((b) => b.id !== id);
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression de l'enveloppe" },
      { status: 400 }
    );
  }
}
