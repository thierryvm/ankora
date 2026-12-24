"use client";

import type {
  BootstrapPayload,
  RecurringItem,
  Transaction,
  TransactionKind,
} from "@/lib/types";

const DB_NAME = "ankora_offline_v1";
const DB_VERSION = 1;
const STORE_SNAPSHOTS = "snapshots";
const STORE_QUEUE = "queue";

export interface OfflineQueuedOp {
  id: string;
  userId: string;
  url: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: unknown;
  label: string;
  createdAt: number;
}

interface SnapshotRecord {
  userId: string;
  savedAt: number;
  payload: BootstrapPayload;
}

const QUEUEABLE_PREFIXES = [
  "/api/transactions",
  "/api/recurring",
  "/api/commitments",
  "/api/goals",
  "/api/budgets",
  "/api/settings",
];

export function isQueueableOfflineRoute(url: string, method: "POST" | "PATCH" | "DELETE"): boolean {
  if (method === "DELETE") return false;
  return QUEUEABLE_PREFIXES.some((prefix) => url.startsWith(prefix));
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: "userId" });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineSnapshot(
  userId: string,
  payload: BootstrapPayload
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
      tx.objectStore(STORE_SNAPSHOTS).put({
        userId,
        savedAt: Date.now(),
        payload,
      } satisfies SnapshotRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadOfflineSnapshot(userId: string): Promise<BootstrapPayload | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOTS).get(userId);
      req.onsuccess = () => {
        const rec = req.result as SnapshotRecord | undefined;
        resolve(rec?.payload ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Identifies one request for good: the server saves it once, however often it is sent. */
export function createRequestId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Sends a change to the server with its request id. */
export function sendChange(op: Pick<OfflineQueuedOp, "id" | "url" | "method" | "body">) {
  return fetch(op.url, {
    method: op.method,
    headers: {
      "Idempotency-Key": op.id,
      ...(op.body ? { "Content-Type": "application/json" } : {}),
    },
    body: op.body ? JSON.stringify(op.body) : undefined,
  });
}

/** Background Sync (Android/Chrome). Never awaited: without a service worker, `ready` never resolves. */
async function requestBackgroundSync(): Promise<void> {
  try {
    if (!("serviceWorker" in navigator)) return;
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    await reg.sync?.register("ankora-offline-sync");
  } catch {
    // Not supported on iOS Safari: the queue is sent when the network or the app comes back.
  }
}

/** Keeps a change for later. Returns false when the device could not store it. */
export async function enqueueOfflineOp(op: Omit<OfflineQueuedOp, "createdAt">): Promise<boolean> {
  const db = await openOfflineDb();
  if (!db) return false;
  const stored = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      tx.objectStore(STORE_QUEUE).put({ ...op, createdAt: Date.now() } satisfies OfflineQueuedOp);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  if (!stored) return false;

  void requestBackgroundSync();
  return true;
}

export async function getOfflineQueue(userId: string): Promise<OfflineQueuedOp[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = (req.result as OfflineQueuedOp[]) ?? [];
        const mine = all
          .filter((item) => item.userId === userId)
          .sort((a, b) => a.createdAt - b.createdAt);
        resolve(mine);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removeOfflineOp(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      tx.objectStore(STORE_QUEUE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Purge complète de toutes les données hors ligne (appelée automatiquement à la déconnexion). */
export async function clearAllOfflineData(): Promise<void> {
  const db = await openOfflineDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_SNAPSHOTS, STORE_QUEUE], "readwrite");
        tx.objectStore(STORE_SNAPSHOTS).clear();
        tx.objectStore(STORE_QUEUE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "ANKORA_CLEAR_CACHE" });
    }
  } catch {
    // Ignore
  }
}

export function describeOfflineOp(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown
): string {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (url.startsWith("/api/transactions") && method === "POST" && typeof b.title === "string") {
    const amt = typeof b.amount === "number" ? ` (${b.amount.toFixed(2).replace(".", ",")} €)` : "";
    return `${b.title}${amt}`;
  }
  if (url.startsWith("/api/recurring")) return "Pointage / mise à jour facture";
  if (url.startsWith("/api/commitments")) return "Mise à jour engagement SPF";
  if (url.startsWith("/api/goals")) return "Mise à jour projet d'épargne";
  if (url.startsWith("/api/budgets")) return "Mise à jour enveloppe";
  if (url.startsWith("/api/settings")) return "Réglages";
  return "Opération hors ligne";
}

/** Applique une mise à jour optimiste locale pour que l'utilisateur voie sa saisie immédiatement hors réseau. */
export function applyOptimisticMutation(
  prev: BootstrapPayload,
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown
): BootstrapPayload {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  if (url.startsWith("/api/transactions") && method === "POST" && !b.bulk) {
    const amount = Number(b.amount ?? 0);
    const kind = (b.kind as TransactionKind) ?? "expense";
    const accountId = (b.account_id as string | null) ?? null;
    const toAccountId = (b.to_account_id as string | null) ?? null;
    const optimisticTx: Transaction = {
      id: `pending_${Date.now()}`,
      title: String(b.title ?? "Opération hors ligne"),
      amount: Number.isFinite(amount) ? amount : 0,
      kind,
      account_id: accountId,
      to_account_id: toAccountId,
      category: String(b.category ?? "Vie courante"),
      tax_category: (b.tax_category as Transaction["tax_category"]) ?? null,
      tax_year: new Date().getFullYear(),
      receipt_label: (b.receipt_label as string | null) ?? null,
      is_provision_transfer: Boolean(b.is_provision_transfer),
      occurred_on:
        typeof b.occurred_on === "string" && b.occurred_on
          ? b.occurred_on
          : new Date().toISOString().slice(0, 10),
      notes: String(b.notes ?? "En attente de synchronisation…"),
    };

    const nextAccounts = prev.accounts.map((acc) => {
      if (kind === "expense" && acc.id === accountId) {
        return { ...acc, balance: Math.round((acc.balance - optimisticTx.amount) * 100) / 100 };
      }
      if (kind === "income" && acc.id === accountId) {
        return { ...acc, balance: Math.round((acc.balance + optimisticTx.amount) * 100) / 100 };
      }
      if (kind === "transfer") {
        if (acc.id === accountId) {
          return { ...acc, balance: Math.round((acc.balance - optimisticTx.amount) * 100) / 100 };
        }
        if (acc.id === toAccountId) {
          return { ...acc, balance: Math.round((acc.balance + optimisticTx.amount) * 100) / 100 };
        }
      }
      return acc;
    });

    return {
      ...prev,
      accounts: nextAccounts,
      transactions: [optimisticTx, ...prev.transactions],
    };
  }

  if (
    url.startsWith("/api/recurring") &&
    method === "PATCH" &&
    b.action === "toggle_month_paid" &&
    typeof b.id === "string" &&
    typeof b.year_month === "string"
  ) {
    const ym = b.year_month;
    const toggle = (item: RecurringItem): RecurringItem => {
      if (item.id !== b.id) return item;
      const exists = item.paid_months.includes(ym);
      if (b.paid === exists) return item;
      return {
        ...item,
        paid_months: exists
          ? item.paid_months.filter((m) => m !== ym)
          : [...item.paid_months, ym],
      };
    };
    return {
      ...prev,
      recurringItems: prev.recurringItems.map(toggle),
      trackedLoans: prev.trackedLoans?.map(toggle),
    };
  }

  if (url.startsWith("/api/settings") && method === "PATCH") {
    return {
      ...prev,
      settings: {
        ...prev.settings,
        ...(b.theme === "dark" || b.theme === "light" ? { theme: b.theme } : {}),
      },
    };
  }

  return prev;
}
