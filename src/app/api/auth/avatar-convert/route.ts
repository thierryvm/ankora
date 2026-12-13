import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/db";
import { checkSlidingRateLimit, extractClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const MAX_BYTES = 18 * 1024 * 1024; // 18 Mo max
const MAX_PIXELS = 64_000_000; // Garde-fou anti-OOM (64 MP max)
const TARGET_MAX_EDGE = 768; // Haute netteté pour le recadrage 256×256

interface HeifImage {
  get_width(): number;
  get_height(): number;
  display(
    imageData: { data: Uint8ClampedArray; width: number; height: number },
    cb: (displayData: { data: Uint8ClampedArray; width: number; height: number } | null) => void
  ): void;
  free?: () => void;
}

interface LibheifModule {
  HeifDecoder: new () => { decode(buffer: Uint8Array): HeifImage[] };
}

interface JpegJsModule {
  encode(
    frameData: { data: Uint8Array | Uint8ClampedArray; width: number; height: number },
    quality?: number
  ): { data: Buffer; width: number; height: number };
}

let cachedLibheif: LibheifModule | null = null;

function getLibheif(): LibheifModule {
  if (!cachedLibheif) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedLibheif = require("libheif-js/wasm-bundle") as LibheifModule;
  }
  return cachedLibheif;
}

/** Réduit proprement un buffer RGBA vers un bord maximal de `maxEdge` px (sous-échantillonnage bilinéaire). */
function downscaleRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxEdge: number
): { data: Uint8Array; width: number; height: number } {
  const longest = Math.max(srcW, srcH);
  if (longest <= maxEdge) {
    return {
      data: new Uint8Array(src.buffer, src.byteOffset, src.byteLength),
      width: srcW,
      height: srcH,
    };
  }

  const scale = maxEdge / longest;
  const dstW = Math.max(1, Math.round(srcW * scale));
  const dstH = Math.max(1, Math.round(srcH * scale));
  const dst = new Uint8Array(dstW * dstH * 4);

  const ratioX = srcW / dstW;
  const ratioY = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, (y + 0.5) * ratioY - 0.5);
    const y0 = Math.max(0, Math.floor(sy));
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    const fy0 = 1 - fy;

    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, (x + 0.5) * ratioX - 0.5);
      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const fx0 = 1 - fx;

      const w00 = fx0 * fy0;
      const w10 = fx * fy0;
      const w01 = fx0 * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;
      const o = (y * dstW + x) * 4;

      dst[o] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
      dst[o + 1] = Math.round(
        src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11
      );
      dst[o + 2] = Math.round(
        src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11
      );
      dst[o + 3] = 255;
    }
  }

  return { data: dst, width: dstW, height: dstH };
}

export async function POST(request: Request) {
  const headers = {
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
  };

  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const rlKey = `avatar-convert:${auth.user.id}:${extractClientIp(request)}`;
    if (checkSlidingRateLimit(rlKey, 15, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Trop de conversions d'images en peu de temps. Patientez quelques minutes." },
        { status: 429, headers }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Aucun fichier image reçu." },
        { status: 400, headers }
      );
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "La photo doit faire moins de 18 Mo." },
        { status: 413, headers }
      );
    }

    const inputBuffer = new Uint8Array(await file.arrayBuffer());
    const libheif = getLibheif();
    const decoder = new libheif.HeifDecoder();
    const images = decoder.decode(inputBuffer);

    if (!images || images.length === 0) {
      return NextResponse.json(
        {
          error:
            "Format HEIC/HEIF non reconnu ou fichier endommagé. Essayez une photo JPEG ou PNG.",
        },
        { status: 422, headers }
      );
    }

    try {
      const primary = images[0];
      const width = primary.get_width();
      const height = primary.get_height();

      if (!width || !height || width * height > MAX_PIXELS) {
        return NextResponse.json(
          { error: "Résolution d'image non prise en charge." },
          { status: 422, headers }
        );
      }

      const rgba = new Uint8ClampedArray(width * height * 4);
      await new Promise<void>((resolve, reject) => {
        primary.display({ data: rgba, width, height }, (displayData) => {
          if (!displayData) {
            reject(new Error("HEIF_DECODE_FAILED"));
          } else {
            resolve();
          }
        });
      });

      const resized = downscaleRgba(rgba, width, height, TARGET_MAX_EDGE);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const jpeg = require("jpeg-js") as JpegJsModule;
      const encoded = jpeg.encode(
        {
          data: resized.data,
          width: resized.width,
          height: resized.height,
        },
        88
      );

      const dataUrl = `data:image/jpeg;base64,${Buffer.from(encoded.data).toString("base64")}`;

      return NextResponse.json(
        {
          dataUrl,
          width: resized.width,
          height: resized.height,
        },
        { status: 200, headers }
      );
    } finally {
      for (const img of images) {
        try {
          img.free?.();
        } catch {
          // Ignore libheif cleanup errors
        }
      }
    }
  } catch (err) {
    console.error("[avatar-convert] HEIC conversion error:", err);
    return NextResponse.json(
      {
        error:
          "Impossible de convertir cette photo iPhone. Essayez de la réenregistrer en JPEG ou PNG.",
      },
      { status: 422, headers }
    );
  }
}
