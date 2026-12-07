"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Move, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

interface AvatarCropModalProps {
  file: File | null;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => Promise<void>;
}

const PREVIEW_SIZE = 224;
const EXPORT_SIZE = 256;
const MAX_UPLOAD_BYTES = 18 * 1024 * 1024; // 18 Mo max
const DECODE_TIMEOUT_MS = 25_000;

function withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(msg)), ms);
    promise.then(
      (v) => {
        window.clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(timer);
        reject(e);
      }
    );
  });
}

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    type.includes("heic") ||
    type.includes("heif")
  );
}

async function decodeImageFile(file: File): Promise<{ img: HTMLImageElement; objectUrl: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Cette image dépasse 18 Mo. Choisissez une photo plus légère.");
  }

  const tryLoadUrl = (src: string, shouldRevoke: boolean) =>
    new Promise<{ img: HTMLImageElement; objectUrl: string }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ img, objectUrl: shouldRevoke ? src : "" });
      img.onerror = () => {
        if (shouldRevoke) URL.revokeObjectURL(src);
        reject(new Error("decode_failed"));
      };
      img.src = src;
    });

  const tryLoadBlob = (blob: Blob) => tryLoadUrl(URL.createObjectURL(blob), true);

  // 1) Essai natif (fonctionne instantanément pour JPEG, PNG, WebP, GIF, AVIF, et HEIC sur Safari/iOS)
  try {
    return await withTimeout(
      tryLoadBlob(file),
      6_000,
      "Délai dépassé lors de la lecture de l'image."
    );
  } catch {
    // 2) Repli conversion serveur HEIC/HEIF (libheif 1.23 moderne, photos iPhone iOS 18+ sur PC Windows/Chrome)
    if (isHeicFile(file) || !file.type || file.type === "application/octet-stream") {
      const formData = new FormData();
      formData.append("file", file);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), DECODE_TIMEOUT_MS);

      try {
        const res = await fetch("/api/auth/avatar-convert", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });
        window.clearTimeout(timer);

        if (res.status === 413) {
          throw new Error(
            "Cette photo iPhone est trop volumineuse pour la conversion en ligne (> 4 Mo). Choisissez une photo plus légère ou en JPEG."
          );
        }

        const payload = (await res.json().catch(() => ({}))) as {
          dataUrl?: string;
          error?: string;
        };

        if (!res.ok || !payload.dataUrl) {
          throw new Error(
            payload.error ||
              "Impossible de convertir cette photo HEIC. Essayez une photo JPEG ou PNG."
          );
        }

        return await tryLoadUrl(payload.dataUrl, false);
      } catch (err) {
        window.clearTimeout(timer);
        if (err instanceof DOMException && err.name === "AbortError") {
          throw new Error(
            "La conversion HEIC a pris trop de temps. Essayez avec une photo plus légère ou en JPEG."
          );
        }
        throw err;
      }
    }
    throw new Error(
      "Format d'image non reconnu. Utilisez une photo JPEG, PNG, WebP ou HEIC (iPhone)."
    );
  }
}

export function AvatarCropModal({ file, onCancel, onConfirm }: AvatarCropModalProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!file) {
      setImgEl(null);
      return;
    }
    let revokedUrl: string | null = null;
    let active = true;
    setLoading(true);
    setError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    decodeImageFile(file)
      .then(({ img, objectUrl }) => {
        revokedUrl = objectUrl;
        if (!active) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setImgEl(img);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Impossible d'ouvrir cette image. Essayez une photo JPEG, PNG ou HEIC."
        );
        setLoading(false);
      });

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [file]);

  // Fermer sur Échap
  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, saving, onCancel]);

  const clampOffset = (
    rawX: number,
    rawY: number,
    currentZoom: number,
    img: HTMLImageElement | null
  ) => {
    if (!img) return { x: 0, y: 0 };
    const baseScale = Math.max(PREVIEW_SIZE / img.naturalWidth, PREVIEW_SIZE / img.naturalHeight);
    const drawnW = img.naturalWidth * baseScale * currentZoom;
    const drawnH = img.naturalHeight * baseScale * currentZoom;
    const maxX = Math.max(0, (drawnW - PREVIEW_SIZE) / 2);
    const maxY = Math.max(0, (drawnH - PREVIEW_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(-maxY, Math.min(maxY, rawY)),
    };
  };

  // Redessiner l'aperçu haute netteté sur le canvas circulaire
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = PREVIEW_SIZE * dpr;
    canvas.height = PREVIEW_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const baseScale = Math.max(
      PREVIEW_SIZE / imgEl.naturalWidth,
      PREVIEW_SIZE / imgEl.naturalHeight
    );
    const drawnW = imgEl.naturalWidth * baseScale * zoom;
    const drawnH = imgEl.naturalHeight * baseScale * zoom;
    const x = (PREVIEW_SIZE - drawnW) / 2 + offset.x;
    const y = (PREVIEW_SIZE - drawnH) / 2 + offset.y;

    ctx.drawImage(imgEl, x, y, drawnW, drawnH);
  }, [imgEl, zoom, offset, loading]);

  if (!file) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !imgEl) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy, zoom, imgEl));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom, imgEl));
  };

  const handleConfirm = async () => {
    if (!imgEl) return;
    setSaving(true);
    setError(null);
    try {
      const outCanvas = document.createElement("canvas");
      outCanvas.width = EXPORT_SIZE;
      outCanvas.height = EXPORT_SIZE;
      const ctx = outCanvas.getContext("2d");
      if (!ctx) throw new Error("Impossible d'exporter l'image.");

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const ratio = EXPORT_SIZE / PREVIEW_SIZE;
      const baseScale = Math.max(
        PREVIEW_SIZE / imgEl.naturalWidth,
        PREVIEW_SIZE / imgEl.naturalHeight
      );
      const drawnW = imgEl.naturalWidth * baseScale * zoom * ratio;
      const drawnH = imgEl.naturalHeight * baseScale * zoom * ratio;
      const x = (EXPORT_SIZE - drawnW) / 2 + offset.x * ratio;
      const y = (EXPORT_SIZE - drawnH) / 2 + offset.y * ratio;

      ctx.fillStyle = "#0b1120";
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);
      ctx.drawImage(imgEl, x, y, drawnW, drawnH);

      // Export WebP optimisé (avec repli JPEG universel si WebP non supporté)
      let dataUrl = outCanvas.toDataURL("image/webp", 0.86);
      if (!dataUrl.startsWith("data:image/webp")) {
        dataUrl = outCanvas.toDataURL("image/jpeg", 0.88);
      }

      await onConfirm(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement de la photo."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ankora-avatar-crop-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={() => !saving && onCancel()}
    >
      <div
        className="apple-sheet animate-sheet w-full max-w-sm space-y-4 rounded-[26px] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 id="ankora-avatar-crop-title" className="text-[16px] font-bold tracking-tight">
              Recadrer votre photo
            </h3>
            <p className="text-[11.5px] text-[var(--text-secondary)]">
              Glissez pour centrer et ajustez le zoom
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label="Fermer le recadrage"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="flex h-[224px] flex-col items-center justify-center gap-2.5 rounded-[20px] bg-[var(--bg-control)] text-[12.5px] text-[var(--text-secondary)]">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-strong)]" />
            <span>Préparation de l&apos;image (conversion HEIC/optimisation)…</span>
          </div>
        ) : error && !imgEl ? (
          <div className="space-y-3 rounded-[16px] border border-[var(--red)]/30 bg-[var(--red-soft)] p-4 text-center text-[12.5px] text-[var(--red)]">
            <p role="alert">{error}</p>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)]"
            >
              Fermer
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2.5">
              <div className="relative flex h-[224px] w-[224px] items-center justify-center overflow-hidden rounded-full border-2 border-[#dfa63c]/60 bg-black shadow-[0_12px_32px_rgba(0,0,0,0.45)] ring-4 ring-white/5">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE, touchAction: "none" }}
                  className="cursor-grab active:cursor-grabbing"
                />
              </div>
              <p className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Move className="h-3 w-3" aria-hidden="true" />
                Déplacez l&apos;image au doigt ou à la souris pour centrer
              </p>
            </div>

            {/* Contrôle de zoom + bouton recentrer */}
            <div className="space-y-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
              <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom ({zoom.toFixed(1)}×)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="inline-flex items-center gap-1 text-[var(--brand-strong)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Recentrer
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  id="ankora-avatar-zoom"
                  aria-label="Niveau de zoom de la photo de profil"
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => handleZoomChange(Number(e.target.value))}
                  className="w-full accent-teal-500"
                />
                <ZoomIn className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-[11px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium text-[var(--red)]"
              >
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onCancel}
                className="min-h-[42px] rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 py-2 text-[13px] font-semibold text-[var(--text-secondary)]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirm}
                className="apple-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[13px] px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement…
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Appliquer cette photo
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
