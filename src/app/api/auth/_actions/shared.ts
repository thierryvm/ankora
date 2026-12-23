import { isThrottled } from "@/lib/auth-throttle";
import { extractClientIp } from "@/lib/rate-limit";

// Protection anti-brute-force (compteurs partagés en base, fenêtre de 15 min)
export const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 12;
export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export function isRateLimited(request: Request): Promise<boolean> {
  return isThrottled(`auth-ip:${extractClientIp(request)}`, MAX_ATTEMPTS_PER_IP, RATE_WINDOW_MS);
}

export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto") || "";
  return proto === "https" || request.url.startsWith("https://");
}
