import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  ensureFeatureTables,
  getMemoryStore,
  getPool,
  isDatabaseReady,
  loadBootstrapData,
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
    const body = CreateBudgetSchema.parse(await request.json());
    const cat = body.category.trim();

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO category_budgets (category, monthly_limit, color, active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (category)
         DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit, color = EXCLUDED.color, active = TRUE`,
        [cat, body.monthly_limit, body.color]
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

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de création de l'enveloppe" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = PatchBudgetSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query(
        `UPDATE category_budgets
         SET category = COALESCE($1, category),
             monthly_limit = COALESCE($2, monthly_limit),
             color = COALESCE($3, color),
             active = COALESCE($4, active)
         WHERE id = $5`,
        [
          body.category?.trim() ?? null,
          body.monthly_limit ?? null,
          body.color ?? null,
          body.active ?? null,
          body.id,
        ]
      );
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

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour de l'enveloppe" },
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
      await getPool().query("DELETE FROM category_budgets WHERE id = $1", [id]);
    } else {
      const store = getMemoryStore();
      store.categoryBudgets = store.categoryBudgets.filter((b) => b.id !== id);
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression de l'enveloppe" },
      { status: 400 }
    );
  }
}
