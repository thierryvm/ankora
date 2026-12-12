const buckets = new Map<string, number[]>();

export function extractClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

/**
 * Limiteur de débit par fenêtre glissante (par clé IP / utilisateur).
 * Purge les clés expirées pour garder une empreinte mémoire minimale.
 */
export function checkSlidingRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    buckets.set(key, recent);
    return true;
  }
  recent.push(now);
  buckets.set(key, recent);

  if (buckets.size > 2000) {
    for (const [k, list] of buckets.entries()) {
      const alive = list.filter((ts) => now - ts < windowMs);
      if (alive.length === 0) buckets.delete(k);
      else buckets.set(k, alive);
    }
  }
  return false;
}
