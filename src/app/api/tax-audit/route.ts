import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { requireApiUser } from "@/lib/db";
import { checkSlidingRateLimit, extractClientIp } from "@/lib/rate-limit";
import { parseMyMinfinText } from "@/lib/tax-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 Mo
const DANGEROUS_PDF_ACTIONS = /\/(JavaScript|JS|Launch|SubmitForm|ImportData|GoToR|RichMedia)\b/;

function zeroOutBytes(buf: Uint8Array | null) {
  if (!buf || buf.byteLength === 0) return;
  try {
    buf.fill(0);
  } catch {
    // Buffer déjà transféré/détaché par pdf.js : plus accessible ici
  }
}

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const rlKey = `tax-audit:${auth.user.id}:${extractClientIp(req)}`;
  if (checkSlidingRateLimit(rlKey, 15, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Trop d'analyses PDF en peu de temps. Patientez quelques minutes." },
      { status: 429 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";

    // Mode 1 : Texte copié/collé directement depuis MyMinfin ou PDS
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as { rawText?: string } | null;
      const rawText = typeof body?.rawText === "string" ? body.rawText.trim() : "";
      if (!rawText || rawText.length < 4) {
        return NextResponse.json(
          { error: "Veuillez coller le texte de votre proposition de déclaration ou importer un PDF." },
          { status: 400 }
        );
      }
      if (rawText.length > 250_000) {
        return NextResponse.json(
          { error: "Le texte collé est trop volumineux." },
          { status: 400 }
        );
      }
      const parsed = parseMyMinfinText(rawText, 1);
      return NextResponse.json({ source: "text", fileName: "Texte collé MyMinfin", parsed });
    }

    // Mode 2 : Upload PDF officiel MyMinfin / PDS (analysé 100 % en mémoire, jamais stocké sur disque)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Aucun fichier PDF fourni." },
          { status: 400 }
        );
      }

      if (file.size === 0 || file.size > MAX_PDF_BYTES) {
        return NextResponse.json(
          { error: "Le fichier PDF doit faire entre 1 octet et 8 Mo." },
          { status: 400 }
        );
      }

      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);

      // Vérification signature magique %PDF- et rejet de scripts/actions actives malveillantes
      const header = new TextDecoder("ascii").decode(bytes.slice(0, 8));
      if (!header.startsWith("%PDF-")) {
        zeroOutBytes(bytes);
        return NextResponse.json(
          { error: "Le fichier sélectionné ne semble pas être un vrai document PDF." },
          { status: 400, headers: { "Cache-Control": "no-store, private" } }
        );
      }

      const rawLatin1 = new TextDecoder("latin1").decode(bytes);
      if (DANGEROUS_PDF_ACTIONS.test(rawLatin1)) {
        zeroOutBytes(bytes);
        return NextResponse.json(
          {
            error:
              "Ce PDF contient des scripts ou actions actives bloqués par sécurité. Utilise le PDF officiel téléchargé depuis MyMinfin.",
          },
          { status: 422, headers: { "Cache-Control": "no-store, private" } }
        );
      }

      try {
        const pdf = await getDocumentProxy(bytes);
        const { text, totalPages } = await extractText(pdf, { mergePages: true });
        const combinedText = Array.isArray(text) ? text.join("\n") : String(text || "");

        if (combinedText.trim().length < 10) {
          return NextResponse.json(
            {
              error:
                "Ce PDF semble être une image scannée sans texte sélectionnable. Utilise le PDF téléchargé directement depuis MyMinfin ou colle tes codes dans l'onglet Texte.",
            },
            { status: 422, headers: { "Cache-Control": "no-store, private" } }
          );
        }

        const parsed = parseMyMinfinText(combinedText, totalPages || 1);
        return NextResponse.json(
          {
            source: "pdf",
            fileName: (file.name || "Declaration_MyMinfin.pdf").split(/[\\/]/).pop()?.slice(0, 96),
            parsed,
          },
          { headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" } }
        );
      } finally {
        zeroOutBytes(bytes);
      }
    }

    return NextResponse.json(
      { error: "Format de requête non pris en charge." },
      { status: 415 }
    );
  } catch (err) {
    console.error("[tax-audit] PDF parsing error:", err);
    return NextResponse.json(
      {
        error:
          "Impossible de lire ce PDF (fichier protégé par mot de passe ou format non standard). Essaie de copier-coller le texte dans l'onglet Texte.",
      },
      { status: 422 }
    );
  }
}
