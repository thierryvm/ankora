"use client";

import { useCallback, useEffect, useState } from "react";

/** Reminders read on this device that the account does not know yet. */
const PENDING_KEY = "ankora_dismissed_notifs_v1";
/** Same rule as the server: one damaged entry must not block the others. */
const VALID_ID = /^notif-[a-zA-Z0-9-]{1,120}$/;

function loadPending(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PENDING_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string" && VALID_ID.test(id)) : [];
  } catch {
    return [];
  }
}

function savePending(ids: string[]): void {
  try {
    if (ids.length === 0) window.localStorage.removeItem(PENDING_KEY);
    else window.localStorage.setItem(PENDING_KEY, JSON.stringify(ids));
  } catch {
    // Storage refused: the reminder stays read until the page closes.
  }
}

/** Sends what is waiting. On failure it stays on the device and leaves at the next opening. */
async function sendPending(): Promise<void> {
  const ids = loadPending();
  if (ids.length === 0) return;
  try {
    const res = await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
      keepalive: true,
    });
    if (res.ok) savePending(loadPending().filter((id) => !ids.includes(id)));
  } catch {
    // Offline
  }
}

/** The reminders already read, kept with the account so that every device agrees. */
export function useReadNotifications(accountIds: string[] | undefined) {
  const [readIds, setReadIds] = useState<string[]>(accountIds ?? []);

  useEffect(() => {
    setReadIds((prev) => [...new Set([...prev, ...(accountIds ?? []), ...loadPending()])]);
  }, [accountIds]);

  useEffect(() => {
    void sendPending();
    const retry = () => void sendPending();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    savePending([...new Set([...loadPending(), id])]);
    void sendPending();
  }, []);

  const showAllAgain = useCallback(async () => {
    setReadIds([]);
    savePending([]);
    try {
      await fetch("/api/notifications", { method: "DELETE" });
    } catch {
      // Offline: the account still has them, they are read again at the next opening.
    }
  }, []);

  return { readIds, markRead, showAllAgain };
}
