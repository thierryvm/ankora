import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  ensureFeatureTables,
  getMemoryStore,
  getPool,
  loadBootstrapData,
  requireApiUser,
  safeApiErrorMessage,
} from "@/lib/db";
import { checkSlidingRateLimit, extractClientIp } from "@/lib/rate-limit";

const CreateFeedbackSchema = z.object({
  kind: z.enum(["bug", "suggestion", "coherence", "question"]),
  title: z.string().min(2).max(120),
  description: z.string().max(1500).optional().default(""),
  page_context: z.string().max(80).optional().default(""),
  user_email: z.string().max(120).optional().default(""),
});

const PatchFeedbackSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "in_progress", "resolved"]).optional(),
  admin_reply: z.string().max(1500).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const rlKey = `feedback:${auth.user.id}:${extractClientIp(request)}`;
    if (checkSlidingRateLimit(rlKey, 10, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Trop de retours envoyés. Réessayez dans quelques minutes." },
        { status: 429 }
      );
    }

    const body = CreateFeedbackSchema.parse(await request.json());
    const authorEmail = auth.user.email || body.user_email.trim();

    if (auth.isDb) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO user_feedback (user_id, kind, title, description, page_context, user_email)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          auth.user.id,
          body.kind,
          body.title.trim(),
          body.description.trim(),
          body.page_context.trim(),
          authorEmail,
        ]
      );
    } else {
      const store = getMemoryStore();
      store.feedbackItems.unshift({
        id: randomUUID(),
        kind: body.kind,
        title: body.title.trim(),
        description: body.description.trim(),
        page_context: body.page_context.trim(),
        status: "open",
        admin_reply: "",
        user_email: authorEmail,
        created_at: new Date().toISOString(),
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur lors de l'envoi du retour") },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    if (!auth.user.is_admin) {
      return NextResponse.json(
        { error: "Action réservée au compte administrateur." },
        { status: 403 }
      );
    }

    const body = PatchFeedbackSchema.parse(await request.json());

    if (auth.isDb) {
      await ensureFeatureTables();
      await getPool().query(
        `UPDATE user_feedback
         SET status = COALESCE($1, status),
             admin_reply = COALESCE($2, admin_reply)
         WHERE id = $3`,
        [body.status ?? null, body.admin_reply?.trim() ?? null, body.id]
      );
    } else {
      const store = getMemoryStore();
      const item = store.feedbackItems.find((f) => f.id === body.id);
      if (item) {
        if (body.status !== undefined) item.status = body.status;
        if (body.admin_reply !== undefined) item.admin_reply = body.admin_reply.trim();
      }
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de mise à jour du retour") },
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

    const isAdmin = Boolean(auth.user.is_admin);
    const viewerEmail = auth.user.email.trim().toLowerCase();

    if (auth.isDb) {
      await ensureFeatureTables();
      if (isAdmin) {
        await getPool().query("DELETE FROM user_feedback WHERE id = $1", [id]);
      } else {
        await getPool().query(
          "DELETE FROM user_feedback WHERE id = $1 AND (user_id = $2 OR (LOWER(user_email) = $3 AND EXISTS (SELECT 1 FROM users WHERE id = $2 AND email_verified)))",
          [id, auth.user.id, viewerEmail]
        );
      }
    } else {
      const store = getMemoryStore();
      store.feedbackItems = store.feedbackItems.filter((f) => {
        if (f.id !== id) return true;
        return !isAdmin && f.user_email.trim().toLowerCase() !== viewerEmail;
      });
    }

    return NextResponse.json(await loadBootstrapData(auth.user.id));
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Erreur de suppression") },
      { status: 400 }
    );
  }
}
