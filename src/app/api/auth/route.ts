import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureFeatureTables, isDatabaseReady } from "@/lib/db";
import { changePassword } from "./_actions/change-password";
import { deleteAccount } from "./_actions/delete-account";
import { login } from "./_actions/login";
import { logout } from "./_actions/logout";
import { register } from "./_actions/register";
import { NO_STORE_HEADERS } from "./_actions/shared";
import { updateProfile } from "./_actions/update-profile";
import { verify2fa } from "./_actions/verify-2fa";

type AuthAction = (request: Request, raw: unknown) => Promise<NextResponse>;

/** The in-memory demo mode is for local use only: never let anyone in without a database. */
function withDatabase(action: AuthAction): AuthAction {
  return async (request, raw) => {
    if (await isDatabaseReady()) {
      await ensureFeatureTables();
    } else if (process.env.VERCEL === "1" || process.env.ANKORA_STRICT_DB === "true") {
      return NextResponse.json(
        { error: "Service temporairement indisponible. Réessaie dans un instant." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    return action(request, raw);
  };
}

/** Each action checks its own session and permissions; this table only routes. */
const ACTIONS = new Map<string, AuthAction>([
  ["logout", logout],
  ["register", withDatabase(register)],
  ["login", withDatabase(login)],
  ["verify_2fa", withDatabase(verify2fa)],
  ["update_profile", withDatabase(updateProfile)],
  ["change_password", withDatabase(changePassword)],
  ["delete_account", withDatabase(deleteAccount)],
]);

const RequestSchema = z.looseObject({ action: z.string() });

export async function POST(request: Request) {
  try {
    const raw = RequestSchema.parse(await request.json());
    const action = ACTIONS.get(raw.action);
    if (!action) return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
    return await action(request, raw);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Paramètres d'authentification invalides." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Erreur d'authentification. Réessaie dans un instant." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}