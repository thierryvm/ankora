import { NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  getMemoryStore,
  getPool,
  isAdminEmail,
  isDatabaseReady,
  loadBootstrapData,
} from "@/lib/db";
import { requireConfirmedIdentity } from "@/lib/identity";
import { UpdateProfileSchema } from "./schemas";
import { NO_STORE_HEADERS } from "./shared";

export async function updateProfile(request: Request, raw: unknown): Promise<NextResponse> {
  const body = UpdateProfileSchema.parse(raw);
  if (await isDatabaseReady()) {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    }
    const pool = getPool();
    const requestedEmail = body.email ? body.email.trim().toLowerCase() : null;
    if (requestedEmail && requestedEmail !== currentUser.email.trim().toLowerCase()) {
      if (!currentUser.is_admin && isAdminEmail(requestedEmail)) {
        return NextResponse.json(
          { error: "Cette adresse e-mail n'est pas autorisée." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const dup = await pool.query(
        "SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1",
        [requestedEmail, currentUser.id]
      );
      if (dup.rows.length > 0) {
        return NextResponse.json(
          { error: "Cette adresse e-mail est déjà utilisée par un autre compte." },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      const refused = await requireConfirmedIdentity(currentUser.id, body.current_password);
      if (refused) return refused;
    }
    const hasAvatarUpdate = body.avatar_url !== undefined;
    const nextAvatarValue = body.avatar_url ? body.avatar_url : null;
    await pool.query(
      `UPDATE users
       SET display_name = COALESCE($1, display_name),
           email_verified = email_verified AND ($2::text IS NULL OR LOWER(email) = $2),
           email = COALESCE($2, email),
           enabled_modules = COALESCE($3::jsonb, enabled_modules),
           avatar_url = CASE WHEN $4::boolean THEN $5 ELSE avatar_url END
       WHERE id = $6`,
      [
        body.display_name ?? null,
        requestedEmail,
        body.enabled_modules ? JSON.stringify(body.enabled_modules) : null,
        hasAvatarUpdate,
        nextAvatarValue,
        currentUser.id,
      ]
    );
    return NextResponse.json(await loadBootstrapData(currentUser.id), {
      headers: NO_STORE_HEADERS,
    });
  } else {
    const store = getMemoryStore();
    if (store.user) {
      if (body.display_name !== undefined) store.user.display_name = body.display_name;
      if (body.email !== undefined) store.user.email = body.email;
      if (body.avatar_url !== undefined) store.user.avatar_url = body.avatar_url || null;
      if (body.enabled_modules !== undefined) store.user.enabled_modules = body.enabled_modules;
    }
    return NextResponse.json(await loadBootstrapData());
  }
}
