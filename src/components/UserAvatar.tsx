"use client";

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-9 w-9 text-[12px]",
  md: "h-10 w-10 text-[13px]",
  lg: "h-14 w-14 text-[18px]",
};

function computeInitials(name?: string | null): string {
  const clean = (name ?? "").trim();
  if (!clean) return "AN";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Avatar de profil premium Ankora :
 * - Si une photo est enregistrée : recadrage circulaire net avec contour verre subtil.
 * - Par défaut : monogramme verre sombre + reflet métallique émeraude/laiton (finition pro).
 */
export function UserAvatar({
  name,
  avatarUrl,
  size = "md",
  className = "",
}: UserAvatarProps) {
  const initials = computeInitials(name);
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl) {
    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden rounded-full ring-1 ring-white/25 shadow-[0_6px_16px_rgba(0,0,0,0.38)] ${sizeClass} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarUrl}
          alt={`Photo de profil de ${name || "l'utilisateur"}`}
          className="h-full w-full object-cover"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/15"
        />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-[#dfa63c]/45 bg-[radial-gradient(circle_at_30%_22%,#1a494d_0%,#0c2329_58%,#071117_100%)] font-bold tracking-[0.04em] text-[#f4f7f8] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_rgba(0,0,0,0.38)] ${sizeClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-0 h-1/2 rounded-t-full bg-gradient-to-b from-white/18 to-transparent"
      />
      <span className="relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{initials}</span>
    </span>
  );
}
