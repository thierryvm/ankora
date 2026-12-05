import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getMemoryStore, getPool, isDatabaseReady, loadBootstrapData } from "@/lib/db";

const CreateAccountSchema = z.object({
  name: z.string().min(1).max(60),
  role: z.enum(["main", "savings", "daily", "other"]),
  institution: z.string().max(60).optional().default(""),
  balance: z.number(),
  color: z.string().max(20).optional().default("#14b8a6"),
});

const PatchAccountSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(60).optional(),
  role: z.enum(["main", "savings", "daily", "other"]).optional(),
  institution: z.string().max(60).optional(),
  balance: z.number().optional(),
  color: z.string().max(20).optional(),
});

export async function POST(request: Request) {
  try {
    const body = CreateAccountSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      const pool = getPool();
      const countRes = await pool.query("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM accounts");
      await pool.query(
        `INSERT INTO accounts (name, role, institution, balance, color, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [body.name, body.role, body.institution, body.balance, body.color, Number(countRes.rows[0].next_order)]
      );
    } else {
      const store = getMemoryStore();
      store.accounts.push({
        id: randomUUID(),
        name: body.name,
        role: body.role,
        institution: body.institution,
        balance: body.balance,
        color: body.color,
        sort_order: store.accounts.length + 1,
      });
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de création de compte" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = PatchAccountSchema.parse(await request.json());

    if (await isDatabaseReady()) {
      await getPool().query(
        `UPDATE accounts
         SET name = COALESCE($1, name),
             role = COALESCE($2, role),
             institution = COALESCE($3, institution),
             balance = COALESCE($4, balance),
             color = COALESCE($5, color)
         WHERE id = $6`,
        [
          body.name ?? null,
          body.role ?? null,
          body.institution ?? null,
          body.balance ?? null,
          body.color ?? null,
          body.id,
        ]
      );
    } else {
      const store = getMemoryStore();
      const target = store.accounts.find((a) => a.id === body.id);
      if (target) {
        Object.assign(target, body);
      }
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour du compte" },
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
      await getPool().query("DELETE FROM accounts WHERE id = $1", [id]);
    } else {
      const store = getMemoryStore();
      store.accounts = store.accounts.filter((a) => a.id !== id);
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression" },
      { status: 400 }
    );
  }
}
