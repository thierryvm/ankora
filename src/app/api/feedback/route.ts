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
    const body = CreateFeedbackSchema.parse(await request.json());
    const current = await loadBootstrapData();
    const authorEmail = current.user?.email || body.user_email.trim();

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO user_feedback (kind, title, description, page_context, user_email)
         VALUES ($1, $2, $3, $4, $5)`,
        [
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

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur lors de l'envoi du retour" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const current = await loadBootstrapData();
    if (!current.user?.is_admin) {
      return NextResponse.json(
        { error: "Action réservée au compte administrateur." },
        { status: 403 }
      );
    }

    const body = PatchFeedbackSchema.parse(await request.json());

    if (await isDatabaseReady()) {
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

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de mise à jour du retour" },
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

    const current = await loadBootstrapData();
    const isAdmin = Boolean(current.user?.is_admin);
    const viewerEmail = (current.user?.email || "").trim().toLowerCase();

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      if (isAdmin) {
        await getPool().query("DELETE FROM user_feedback WHERE id = $1", [id]);
      } else {
        await getPool().query(
          "DELETE FROM user_feedback WHERE id = $1 AND LOWER(user_email) = $2",
          [id, viewerEmail]
        );
      }
    } else {
      const store = getMemoryStore();
      store.feedbackItems = store.feedbackItems.filter((f) => {
        if (f.id !== id) return true;
        return !isAdmin && f.user_email.trim().toLowerCase() !== viewerEmail;
      });
    }

    return NextResponse.json(await loadBootstrapData());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erreur de suppression" },
      { status: 400 }
    );
  }
}
