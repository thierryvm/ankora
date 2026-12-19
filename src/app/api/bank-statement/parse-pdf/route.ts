import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { requireApiUser } from "@/lib/db";
import { checkSlidingRateLimit, extractClientIp } from "@/lib/rate-limit";
import {
  parseBankStatementPdfPages,
  type PdfPositionedItem,
} from "@/lib/bank-statement-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 Mo
const MAX_PDF_PAGES = 35;
const MAX_EXTRACTED_CHARS = 500_000;

// Mots-clés PDF d'exécution active interdits dans un relevé bancaire légitime
const DANGEROUS_PDF_ACTIONS = /\/(JavaScript|JS|Launch|SubmitForm|ImportData|GoToR|RichMedia)\b/;

interface RawPdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
}

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() || "releve_bancaire.pdf";
  return (
    base
      .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
      .trim()
      .slice(0, 96) || "releve_bancaire.pdf"
  );
}

function zeroOutBytes(buf: Uint8Array | null) {
  if (!buf || buf.byteLength === 0) return;
  try {
    buf.fill(0);
  } catch {
    // Buffer déjà transféré/détaché par pdf.js
  }
}

function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * POST /api/bank-statement/parse-pdf
 * Analyse un relevé bancaire PDF (Belfius, BNP, ING, CBC/KBC, Revolut, BoursoBank,
 * Crédit Agricole, etc.) 100 % en mémoire vive — jamais enregistré sur disque.
 */
export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const rlKey = `bank-pdf:${auth.user.id}:${extractClientIp(req)}`;
  if (checkSlidingRateLimit(rlKey, 20, 15 * 60 * 1000)) {
    return noStoreJson(
      { error: "Trop d'analyses PDF en peu de temps. Patientez quelques minutes." },
      429
    );
  }

  let bytes: Uint8Array | null = null;
  try {
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return noStoreJson(
        { error: "Format de requête invalide. Envoyez le fichier PDF en multipart/form-data." },
        415
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return noStoreJson({ error: "Aucun fichier PDF fourni." }, 400);
    }

    const safeName = sanitizeFileName(file.name || "releve_bancaire.pdf");
    if (!safeName.toLowerCase().endsWith(".pdf")) {
      return noStoreJson({ error: "Seuls les fichiers avec l'extension .pdf sont acceptés." }, 400);
    }

    if (file.type && file.type !== "application/pdf" && file.type !== "application/octet-stream") {
      return noStoreJson({ error: "Type MIME invalide : un fichier PDF est requis." }, 400);
    }

    if (file.size === 0 || file.size > MAX_PDF_BYTES) {
      return noStoreJson(
        { error: "Le relevé PDF doit faire entre 1 octet et 8 Mo." },
        400
      );
    }

    bytes = new Uint8Array(await file.arrayBuffer());

    // 1) Vérification signature magique %PDF-
    const magic = new TextDecoder("ascii").decode(bytes.slice(0, 8));
    if (!magic.startsWith("%PDF-")) {
      return noStoreJson(
        { error: "Le fichier sélectionné n'est pas un document PDF valide." },
        400
      );
    }

    // 2) Scan anti-scripts / actions actives malveillantes dans le flux PDF brut
    const rawLatin1 = new TextDecoder("latin1").decode(bytes);
    if (DANGEROUS_PDF_ACTIONS.test(rawLatin1)) {
      return noStoreJson(
        {
          error:
            "Ce fichier PDF contient des scripts ou actions actives bloqués par mesure de sécurité. Téléchargez l'extrait officiel directement depuis votre banque ou utilisez le format CSV.",
        },
        422
      );
    }

    // 3) Extraction structurée page par page avec plafonds anti-DoS
    const pdf = await getDocumentProxy(bytes);
    const totalPages = Math.min(pdf.numPages || 1, MAX_PDF_PAGES);
    const positionedPages: PdfPositionedItem[][] = [];
    let totalChars = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageItems: PdfPositionedItem[] = [];
      for (const raw of content.items as RawPdfTextItem[]) {
        if (typeof raw?.str !== "string" || !raw.str.trim()) continue;
        totalChars += raw.str.length;
        if (totalChars > MAX_EXTRACTED_CHARS) break;
        const tr = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
        pageItems.push({
          str: raw.str,
          x: Number(tr[4]) || 0,
          y: Number(tr[5]) || 0,
          width: typeof raw.width === "number" ? raw.width : undefined,
        });
      }
      positionedPages.push(pageItems);
      if (totalChars > MAX_EXTRACTED_CHARS) break;
    }

    const hasSelectableText = positionedPages.some((p) => p.length >= 3);
    if (!hasSelectableText) {
      return noStoreJson(
        {
          error:
            "Ce PDF semble être une image scannée sans texte sélectionnable. Téléchargez le PDF numérique directement depuis votre application bancaire (Belfius, BNP, Revolut, etc.) ou utilisez un export CSV.",
        },
        422
      );
    }

    let fallbackText = "";
    try {
      const extracted = await extractText(pdf, { mergePages: true });
      fallbackText = (
        Array.isArray(extracted.text) ? extracted.text.join("\n") : String(extracted.text || "")
      ).slice(0, MAX_EXTRACTED_CHARS);
    } catch {
      // Positioned text suffit déjà
    }

    const parsed = parseBankStatementPdfPages(positionedPages, fallbackText);

    return noStoreJson({
      fileName: safeName,
      totalPages,
      parsed,
    });
  } catch (err) {
    console.error("[bank-statement/parse-pdf] PDF extraction error:", err);
    return noStoreJson(
      {
        error:
          "Impossible de lire ce PDF (fichier protégé par mot de passe ou format non standard). Essaie avec l'extrait PDF non verrouillé ou un export CSV.",
      },
      422
    );
  } finally {
    zeroOutBytes(bytes);
  }
}
