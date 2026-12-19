import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { encryptSensitiveField } from "@/lib/crypto";
import { validateCardLast4Input, validateIbanInput } from "@/lib/iban";
import {
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
  safeApiErrorMessage,
} from "@/lib/db";

const SafeIbanField = z
  .string()
  .max(42)
  .superRefine((val, ctx) => {
    const check = validateIbanInput(val);
    if (!check.valid && check.error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.error });
    }
  });

const SafeLast4Field = z
  .string()
  .max(4)
  .superRefine((val, ctx) => {
    const check = validateCardLast4Input(val);
    if (!check.valid && check.error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.error });
    }
  });

const CreateAccountSchema = z.object({
  name: z.string().min(1).max(60),
  role: z.enum(["main", "savings", "daily", "cash", "other"]),
  institution: z.string().max(60).optional().default(""),
  balance: z.number(),
  color: z.string().max(20).optional().default("#14b8a6"),
  card_network: z.enum(["bancontact", "visa", "mastercard", "amex", "savings"]).optional().default("bancontact"),
  card_tier: z.enum(["classic", "black", "gold", "platinum", "rose"]).optional().default("classic"),
  iban: SafeIbanField.optional().default(""),
  card_last4: SafeLast4Field.optional().default(""),
});

const PatchAccountSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(60).optional(),
  role: z.enum(["main", "savings", "daily", "cash", "other"]).optional(),
  institution: z.string().max(60).optional(),
  balance: z.number().optional(),
  color: z.string().max(20).optional(),
  card_network: z.enum(["bancontact", "visa", "mastercard", "amex", "savings"]).optional(),
  card_tier: z.enum(["classic", "black", "gold", "platinum", "rose"]).optional(),
  iban: SafeIbanField.optional(),
  card_last4: SafeLast4Field.optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = CreateAccountSchema.parse(await request.json());

    if (auth.isDb) {
      const pool = getPool();
      const countRes = await pool.query(
        "SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM accounts WHERE user_id = $1",
        [auth.user.id]
      );
      const encryptedIban = encryptSensitiveField(body.iban);
      await pool.query(
        `INSERT INTO accounts (user_id, name, role, institution, balance, color, card_network, card_tier, iban, card_last4, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          auth.user.id,
          body.name,
          body.role,
          body.institution,
          body.balance,
          body.color,
          body.card_network,
          body.card_tier,
          encryptedIban,
          body.card_last4,
          Number(countRes.rows[0].next_order),
        ]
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
        card_network: body.card_network,
        card_tier: body.card_tier,
        iban: body.iban,
        card_last4: body.card_last4,
        sort_order: store.accounts.length + 1,
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de création de compte") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = PatchAccountSchema.parse(await request.json());

    if (auth.isDb) {
      const encryptedIban =
        body.iban !== undefined ? encryptSensitiveField(body.iban) : null;
      const res = await getPool().query(
        `UPDATE accounts
         SET name = COALESCE($1, name),
             role = COALESCE($2, role),
             institution = COALESCE($3, institution),
             balance = COALESCE($4, balance),
             color = COALESCE($5, color),
             card_network = COALESCE($6, card_network),
             card_tier = COALESCE($7, card_tier),
             iban = COALESCE($8, iban),
             card_last4 = COALESCE($9, card_last4)
         WHERE id = $10 AND user_id = $11`,
        [
          body.name ?? null,
          body.role ?? null,
          body.institution ?? null,
          body.balance ?? null,
          body.color ?? null,
          body.card_network ?? null,
          body.card_tier ?? null,
          encryptedIban,
          body.card_last4 ?? null,
          body.id,
          auth.user.id,
        ]
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      const target = store.accounts.find((a) => a.id === body.id);
      if (target) {
        Object.assign(target, body);
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de mise à jour du compte") },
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
        "DELETE FROM accounts WHERE id = $1 AND user_id = $2",
        [id, auth.user.id]
      );
      if (res.rowCount === 0) {
        return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
      }
    } else {
      const store = getMemoryStore();
      store.accounts = store.accounts.filter((a) => a.id !== id);
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de suppression") },
      { status: 400 }
    );
  }
}
