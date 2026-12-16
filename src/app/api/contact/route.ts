import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  ensureFeatureTables,
  getMemoryStore,
  getPool,
  isDatabaseReady,
  safeApiErrorMessage,
} from "@/lib/db";
import { checkSlidingRateLimit, extractClientIp } from "@/lib/rate-limit";

const PublicContactSchema = z.object({
  name: z.string().trim().min(2, "Indique ton nom ou prénom (2 caractères min.).").max(80),
  email: z.string().trim().email("Adresse e-mail invalide.").max(120),
  topic: z.enum(["rgpd", "question", "bug", "autre"]).default("question"),
  message: z
    .string()
    .trim()
    .min(10, "Écris au moins 10 caractères pour expliquer ta demande.")
    .max(1500, "Message trop long (1 500 caractères maximum)."),
  // Champ piège anti-spam (doit rester vide)
  website: z.string().max(200).optional().default(""),
});

const TOPIC_LABELS: Record<z.infer<typeof PublicContactSchema>["topic"], string> = {
  rgpd: "Demande RGPD",
  question: "Question",
  bug: "Anomalie",
  autre: "Contact",
};

export async function POST(request: Request) {
  try {
    const ip = extractClientIp(request);
    if (checkSlidingRateLimit(`public-contact:${ip}`, 4, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Trop de messages envoyés récemment. Réessaie dans quelques minutes." },
        { status: 429 }
      );
    }

    const body = PublicContactSchema.parse(await request.json());

    // Si le champ honeypot est rempli par un robot, on répond OK sans rien enregistrer
    if (body.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    const feedbackKind = body.topic === "bug" ? "bug" : "question";
    const feedbackTitle = `[${TOPIC_LABELS[body.topic]}] ${body.name}`.slice(0, 120);
    const feedbackDesc = body.message;
    const senderEmail = body.email.toLowerCase();

    if (await isDatabaseReady()) {
      await ensureFeatureTables();
      await getPool().query(
        `INSERT INTO user_feedback (user_id, kind, title, description, page_context, user_email)
         VALUES (NULL, $1, $2, $3, $4, $5)`,
        [feedbackKind, feedbackTitle, feedbackDesc, "Contact public (visiteur)", senderEmail]
      );
    } else {
      const store = getMemoryStore();
      store.feedbackItems.unshift({
        id: randomUUID(),
        kind: feedbackKind,
        title: feedbackTitle,
        description: feedbackDesc,
        page_context: "Contact public (visiteur)",
        status: "open",
        admin_reply: "",
        user_email: senderEmail,
        created_at: new Date().toISOString(),
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Impossible d'envoyer le message pour le moment.") },
      { status: 400 }
    );
  }
}
