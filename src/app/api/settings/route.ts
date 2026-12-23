import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
  safeApiErrorMessage,
} from "@/lib/db";

const SettingsPatchSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  savings_target_mode: z.enum(["smart", "fixed", "percent"]).optional(),
  savings_target_amount: z.number().min(0).max(1_000_000).optional(),
  savings_target_percent: z.number().min(0).max(100).optional(),
  living_floor_amount: z.number().min(0).max(1_000_000).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const body = SettingsPatchSchema.parse(await request.json());

    if (auth.isDb) {
      const pool = getPool();
      const existing = await pool.query(
        "SELECT id FROM app_settings WHERE user_id = $1 LIMIT 1",
        [auth.user.id]
      );
      if (existing.rows.length === 0) {
        await pool.query(
          `INSERT INTO app_settings (user_id, app_name, theme, savings_target_mode, savings_target_amount, savings_target_percent, living_floor_amount)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            auth.user.id,
            "Ankora",
            body.theme ?? "dark",
            body.savings_target_mode ?? "smart",
            body.savings_target_amount ?? 250,
            body.savings_target_percent ?? 10,
            body.living_floor_amount ?? 600,
          ]
        );
      } else {
        await pool.query(
          `UPDATE app_settings
           SET app_name = 'Ankora',
               theme = COALESCE($1, theme),
               savings_target_mode = COALESCE($2, savings_target_mode),
               savings_target_amount = COALESCE($3, savings_target_amount),
               savings_target_percent = COALESCE($4, savings_target_percent),
               living_floor_amount = COALESCE($5, living_floor_amount),
               updated_at = NOW()
           WHERE id = $6 AND user_id = $7`,
          [
            body.theme ?? null,
            body.savings_target_mode ?? null,
            body.savings_target_amount ?? null,
            body.savings_target_percent ?? null,
            body.living_floor_amount ?? null,
            existing.rows[0].id,
            auth.user.id,
          ]
        );
      }
    } else {
      const store = getMemoryStore();
      store.settings = { ...store.settings, ...body, app_name: "Ankora" };
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de mise à jour des paramètres") },
      { status: 400 }
    );
  }
}
