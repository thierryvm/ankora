import { NextResponse } from "next/server";
import { Pool, types } from "pg";
import { z } from "zod";
import { getSessionCookie } from "./auth";
import { todayBrusselsIso } from "./budget";
import { decryptSensitiveField, hashSessionToken } from "./crypto";
import { migrateSchema } from "./schema";
import { createInitialFallbackState } from "./seed-fallback";
import type {
  Account,
  AppSettings,
  BootstrapPayload,
  CategoryBudget,
  Commitment,
  CommitmentPhase,
  RecurringItem,
  SavingsGoal,
  Transaction,
  UserFeedbackItem,
  UserProfile,
} from "./types";

// Conserver les colonnes PostgreSQL DATE (OID 1082) en chaîne brute "YYYY-MM-DD"
// pour éviter tout décalage -1 jour entre minuit CET/CEST et UTC.
types.setTypeParser(1082, (val: string) => val);

declare global {
  var __ankoraPool: Pool | undefined;
  var __ankoraMemory: BootstrapPayload | undefined;
  var __ankoraFeatureTablesReady: boolean | undefined;
}

const RAW_DB_URL =
  process.env.DATABASE_URL || "postgresql://ankora:ankora_local_dev@127.0.0.1:5440/ankora";

// Sur Windows + Docker Desktop, "localhost" tente IPv6 (::1) qui peut provoquer des timeouts
// lors de requêtes concurrentes : on force IPv4 127.0.0.1 pour les connexions locales.
const DEFAULT_DB_URL = RAW_DB_URL.replace("@localhost:", "@127.0.0.1:");

function needsSsl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("supabase.co") ||
    lower.includes("supabase.com") ||
    lower.includes("sslmode=require") ||
    process.env.PGSSLMODE === "require"
  );
}

const DB_SCHEMA = (process.env.ANKORA_DB_SCHEMA || "")
  .trim()
  .replace(/[^a-zA-Z0-9_]/g, "");

export function getPool(): Pool {
  if (!globalThis.__ankoraPool) {
    const isRemote = needsSsl(DEFAULT_DB_URL);
    globalThis.__ankoraPool = new Pool({
      connectionString: DEFAULT_DB_URL,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: isRemote ? 5000 : 20000,
      max: isRemote ? 4 : 15,
      allowExitOnIdle: true,
      ssl: isRemote ? { rejectUnauthorized: false } : undefined,
      ...(DB_SCHEMA ? { options: `-c search_path=${DB_SCHEMA},public` } : {}),
    });
  }
  return globalThis.__ankoraPool;
}

export function getMemoryStore(): BootstrapPayload {
  if (!globalThis.__ankoraMemory) {
    globalThis.__ankoraMemory = createInitialFallbackState();
  }
  return globalThis.__ankoraMemory;
}

function num(v: unknown): number {
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isoDateOnly(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    return v.slice(0, 10);
  }
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

export async function isDatabaseReady(): Promise<boolean> {
  try {
    await getPool().query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

/** No default address: without ANKORA_ADMIN_EMAIL, nobody becomes admin by e-mail. */
function configuredAdminEmails(): string[] {
  return (process.env.ANKORA_ADMIN_EMAIL || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email) && configuredAdminEmails().includes(String(email).trim().toLowerCase());
}

function mapUserRow(u: Record<string, unknown>): UserProfile {
  const email = String(u.email || "");
  const backupCodes = Array.isArray(u.totp_backup_codes) ? u.totp_backup_codes : [];
  const verifiedAt =
    u.totp_verified_at instanceof Date
      ? u.totp_verified_at.toISOString()
      : u.totp_verified_at
        ? String(u.totp_verified_at)
        : null;
  return {
    id: String(u.id),
    email,
    display_name: String(u.display_name || "Utilisateur"),
    avatar_url: typeof u.avatar_url === "string" && u.avatar_url.length > 0 ? u.avatar_url : null,
    is_admin: Boolean(u.is_admin),
    passkey_enabled: Boolean(u.passkey_enabled) || Number(u.passkey_count ?? 0) > 0,
    passkey_count: Number(u.passkey_count ?? 0),
    mfa_enabled: Boolean(u.mfa_enabled),
    mfa_verified_at: verifiedAt,
    mfa_backup_codes_count: backupCodes.length,
    enabled_modules: (u.enabled_modules as UserProfile["enabled_modules"]) ?? {
      taxes: true,
      commitments: true,
      lissage: true,
      csvImport: true,
    },
  };
}

export async function ensureFeatureTables(): Promise<void> {
  if (globalThis.__ankoraFeatureTablesReady) return;
  const pool = getPool();
  await migrateSchema(pool);

  const adminEmails = configuredAdminEmails();
  if (adminEmails.length > 0) {
    await pool.query(
      `UPDATE users SET is_admin = TRUE
       WHERE NOT is_admin AND email_verified AND LOWER(email) = ANY($1::text[])`,
      [adminEmails]
    );
  }

  globalThis.__ankoraFeatureTablesReady = true;
}

/**
 * Initialise un espace 100 % vierge et privé pour un nouvel utilisateur inscrit.
 * Ne copie jamais aucune donnée ni solde d'un autre compte.
 */
export async function seedNewUserWorkspace(userId: string): Promise<void> {
  const pool = getPool();
  await ensureFeatureTables();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Accueil débutant & universel (francophonie) : modules fiscaux belges désactivés par défaut, activables en 1 clic dans Profil
    await client.query(
      `UPDATE users
       SET enabled_modules = '{"lissage": true, "commitments": false, "taxes": false, "csvImport": true}'::jsonb
       WHERE id = $1`,
      [userId]
    );
    await client.query(
      `INSERT INTO app_settings (user_id, app_name, currency, theme, savings_target_mode, savings_target_amount, savings_target_percent, living_floor_amount)
       VALUES ($1, 'Ankora', 'EUR', 'dark', 'smart', 200, 10, 600)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    const existingAcc = await client.query(
      "SELECT COUNT(*)::int AS cnt FROM accounts WHERE user_id = $1",
      [userId]
    );
    if (Number(existingAcc.rows[0]?.cnt ?? 0) === 0) {
      await client.query(
        `INSERT INTO accounts (user_id, name, role, institution, balance, color, card_network, card_tier, sort_order)
         VALUES
           ($1, 'Compte Principal', 'main', 'Ma banque', 0.00, '#14b8a6', 'bancontact', 'classic', 1),
           ($1, 'Compte Épargne', 'savings', 'Épargne', 0.00, '#0d9488', 'savings', 'classic', 2),
           ($1, 'Vie courante', 'daily', 'Carte quotidienne', 0.00, '#0075EB', 'mastercard', 'classic', 3)`,
        [userId]
      );
    }
    await client.query(
      `INSERT INTO category_budgets (user_id, category, monthly_limit, color)
       VALUES
         ($1, 'Courses', 350.00, '#5eead4'),
         ($1, 'Restos & Sorties', 120.00, '#7aa2f7'),
         ($1, 'Carburant & Mobilité', 150.00, '#d4a853')
       ON CONFLICT (user_id, category) DO NOTHING`,
      [userId]
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Résout strictement l'utilisateur connecté via le cookie de session HttpOnly.
 * Ne renvoie JAMAIS un autre utilisateur en cas d'absence ou d'expiration de session.
 */
export async function getAuthenticatedUser(): Promise<UserProfile | null> {
  const token = await getSessionCookie();
  if (!token) return null;

  if (!(await isDatabaseReady())) {
    return getMemoryStore().user;
  }
  await ensureFeatureTables();

  const hashedToken = hashSessionToken(token);
  const sessRes = await getPool().query(
    `SELECT u.id, u.email, u.display_name, u.avatar_url, u.is_admin, u.passkey_enabled, u.mfa_enabled, u.totp_verified_at, u.totp_backup_codes, u.enabled_modules,
            (SELECT COUNT(*)::int FROM user_passkeys pk WHERE pk.user_id = u.id) AS passkey_count
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE (s.token = $1 OR s.token = $2) AND s.expires_at > NOW()
     LIMIT 1`,
    [hashedToken, token]
  );
  if (!sessRes.rows[0]) return null;
  return mapUserRow(sessRes.rows[0]);
}

export type ApiAuthResult =
  | { ok: true; isDb: boolean; user: UserProfile }
  | { ok: false; response: NextResponse };

export async function requireApiUser(): Promise<ApiAuthResult> {
  const dbReady = await isDatabaseReady();
  if (!dbReady) {
    if (process.env.VERCEL === "1" || process.env.ANKORA_STRICT_DB === "true") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Base de données temporairement indisponible." },
          { status: 503 }
        ),
      };
    }
    const memUser = getMemoryStore().user;
    if (!memUser) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Authentification requise." }, { status: 401 }),
      };
    }
    return { ok: true, isDb: false, user: memUser };
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentification requise." }, { status: 401 }),
    };
  }
  return { ok: true, isDb: true, user };
}

/**
 * Vérifie que chaque account_id fourni appartient bien à l'utilisateur authentifié (anti-IDOR / anti-sondage FK).
 */
export async function assertOwnedAccounts(
  userId: string,
  accountIds: (string | null | undefined)[]
): Promise<boolean> {
  const uniqueIds = Array.from(
    new Set(accountIds.filter((id): id is string => typeof id === "string" && id.length > 0))
  );
  if (uniqueIds.length === 0) return true;
  const res = await getPool().query(
    "SELECT COUNT(*)::int AS cnt FROM accounts WHERE user_id = $1 AND id = ANY($2::uuid[])",
    [userId, uniqueIds]
  );
  return Number(res.rows[0]?.cnt ?? 0) === uniqueIds.length;
}

/**
 * Retourne un message d'erreur sûr pour le client sans jamais exposer de contraintes SQL internes.
 */
export function safeApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof z.ZodError) {
    return err.issues[0]?.message || fallback;
  }
  return fallback;
}

/**
 * Charge l'espace complet d'un utilisateur authentifié, strictement isolé par user_id.
 * Retourne `null` si aucun utilisateur n'est connecté en mode PostgreSQL (affichera l'écran de connexion).
 */
/** Loans paid by someone else leave the list that every total is worked out from. */
function splitTrackedLoans(items: RecurringItem[]) {
  return {
    recurringItems: items.filter((item) => !item.tracked_only),
    trackedLoans: items.filter((item) => item.tracked_only),
  };
}

export async function loadBootstrapData(overrideUserId?: string): Promise<BootstrapPayload | null> {
  const dbReady = await isDatabaseReady();
  if (!dbReady) {
    if (process.env.VERCEL === "1" || process.env.ANKORA_STRICT_DB === "true") {
      return null;
    }
    const store = getMemoryStore();
    return { ...store, ...splitTrackedLoans(store.recurringItems) };
  }

  const pool = getPool();
  await ensureFeatureTables();

  let user: UserProfile | null = null;
  if (overrideUserId) {
    const uRes = await pool.query(
      `SELECT u.id, u.email, u.display_name, u.avatar_url, u.is_admin, u.passkey_enabled, u.mfa_enabled, u.totp_verified_at, u.totp_backup_codes, u.enabled_modules,
              (SELECT COUNT(*)::int FROM user_passkeys pk WHERE pk.user_id = u.id) AS passkey_count
       FROM users u WHERE u.id = $1 LIMIT 1`,
      [overrideUserId]
    );
    if (uRes.rows[0]) {
      user = mapUserRow(uRes.rows[0]);
    }
  } else {
    user = await getAuthenticatedUser();
  }

  if (!user) {
    return null;
  }

  const uid = user.id;
  const viewerEmailLower = user.email.trim().toLowerCase();

  const [
    settingsRes,
    accountsRes,
    recurringRes,
    commitmentsRes,
    phasesRes,
    txRes,
    budgetsRes,
    goalsRes,
    feedbackRes,
    readsRes,
  ] = await Promise.all([
    pool.query("SELECT * FROM app_settings WHERE user_id = $1 LIMIT 1", [uid]),
    pool.query(
      "SELECT * FROM accounts WHERE user_id = $1 ORDER BY sort_order ASC, name ASC, id ASC",
      [uid]
    ),
    pool.query(
      "SELECT * FROM recurring_items WHERE user_id = $1 ORDER BY kind ASC, due_day ASC, title ASC, id ASC",
      [uid]
    ),
    pool.query("SELECT * FROM commitments WHERE user_id = $1 ORDER BY title ASC, id ASC", [uid]),
    pool.query(
      "SELECT * FROM commitment_phases WHERE user_id = $1 ORDER BY phase_order ASC, id ASC",
      [uid]
    ),
    pool.query(
      `SELECT * FROM (
         (SELECT * FROM transactions WHERE user_id = $1 ORDER BY occurred_on DESC, created_at DESC, id DESC LIMIT 2000)
         UNION
         (SELECT * FROM transactions WHERE user_id = $1 AND tax_category IS NOT NULL)
       ) AS t
       ORDER BY occurred_on DESC, created_at DESC, id DESC`,
      [uid]
    ),
    pool.query(
      "SELECT * FROM category_budgets WHERE user_id = $1 ORDER BY monthly_limit DESC, category ASC",
      [uid]
    ),
    pool.query(
      "SELECT * FROM savings_goals WHERE user_id = $1 ORDER BY created_at ASC, title ASC",
      [uid]
    ),
    user.is_admin
      ? pool.query("SELECT * FROM user_feedback ORDER BY created_at DESC LIMIT 80")
      : pool.query(
          "SELECT * FROM user_feedback WHERE user_id = $1 OR (LOWER(user_email) = $2 AND EXISTS (SELECT 1 FROM users WHERE id = $1 AND email_verified)) ORDER BY created_at DESC LIMIT 50",
          [uid, viewerEmailLower]
        ),
    pool.query("SELECT notification_id FROM notification_reads WHERE user_id = $1", [uid]),
  ]);

  const rawSettings = settingsRes.rows[0];
  const settings: AppSettings = rawSettings
    ? {
        id: rawSettings.id,
        app_name: "Ankora",
        currency: rawSettings.currency,
        theme: rawSettings.theme,
        savings_target_mode: rawSettings.savings_target_mode,
        savings_target_amount: num(rawSettings.savings_target_amount),
        savings_target_percent: num(rawSettings.savings_target_percent),
        living_floor_amount:
          rawSettings.living_floor_amount === undefined || rawSettings.living_floor_amount === null
            ? 600
            : num(rawSettings.living_floor_amount),
      }
    : createInitialFallbackState().settings;

  const accounts: Account[] = accountsRes.rows.map((r) => ({
    id: r.id,
    name: r.name,
    role: r.role,
    institution: r.institution || "",
    balance: num(r.balance),
    color: r.color || "#14b8a6",
    card_network: r.card_network || (r.role === "savings" ? "savings" : "bancontact"),
    card_tier: r.card_tier || "classic",
    iban: decryptSensitiveField(r.iban),
    card_last4: r.card_last4 || "",
    sort_order: Number(r.sort_order ?? 0),
  }));

  const allRecurringItems: RecurringItem[] = recurringRes.rows.map((r) => ({
    id: r.id,
    title: r.title,
    kind: r.kind,
    amount: num(r.amount),
    frequency: r.frequency,
    account_id: r.account_id,
    provision_account_id: r.provision_account_id,
    provisioned_so_far: num(r.provisioned_so_far),
    due_day: Number(r.due_day ?? 1),
    next_due_date: isoDateOnly(r.next_due_date),
    loan_end_month: r.loan_end_month ?? null,
    loan_followed_from: r.loan_followed_from ?? null,
    tracked_only: Boolean(r.tracked_only),
    category: r.category || "Autre",
    tax_category: r.tax_category || null,
    paid_months: Array.isArray(r.paid_months) ? r.paid_months : [],
    active: Boolean(r.active),
    notes: r.notes || "",
  }));

  const phasesByCommitment = new Map<string, CommitmentPhase[]>();
  for (const p of phasesRes.rows) {
    const list = phasesByCommitment.get(p.commitment_id) ?? [];
    list.push({
      id: p.id,
      commitment_id: p.commitment_id,
      phase_order: Number(p.phase_order ?? 1),
      label: p.label,
      monthly_amount: num(p.monthly_amount),
      months_count: Number(p.months_count ?? 1),
      months_paid: Number(p.months_paid ?? 0),
      start_date: isoDateOnly(p.start_date),
      is_balloon_balance: Boolean(p.is_balloon_balance),
    });
    phasesByCommitment.set(p.commitment_id, list);
  }

  const commitments: Commitment[] = commitmentsRes.rows.map((c) => ({
    id: c.id,
    title: c.title,
    creditor: c.creditor,
    commitment_type: c.commitment_type,
    total_initial: num(c.total_initial),
    remaining_balance: num(c.remaining_balance),
    account_id: c.account_id,
    tax_category: c.tax_category || null,
    renegotiable: Boolean(c.renegotiable),
    review_date: isoDateOnly(c.review_date),
    status: c.status,
    paid_months: Array.isArray(c.paid_months) ? c.paid_months : [],
    notes: c.notes || "",
    phases: phasesByCommitment.get(c.id) ?? [],
  }));

  const transactions: Transaction[] = txRes.rows.map((t) => ({
    id: t.id,
    title: t.title,
    amount: num(t.amount),
    kind: t.kind,
    account_id: t.account_id,
    to_account_id: t.to_account_id,
    category: t.category || "Vie courante",
    tax_category: t.tax_category || null,
    tax_year: Number(t.tax_year ?? new Date().getFullYear()),
    receipt_label: t.receipt_label || null,
    occurred_on: isoDateOnly(t.occurred_on) || todayBrusselsIso(),
    is_provision_transfer: Boolean(t.is_provision_transfer),
    notes: t.notes || "",
    created_at: t.created_at instanceof Date ? t.created_at.toISOString() : undefined,
  }));

  const categoryBudgets: CategoryBudget[] = budgetsRes.rows.map((b) => ({
    id: b.id,
    category: b.category,
    monthly_limit: num(b.monthly_limit),
    color: b.color || "#5eead4",
    active: Boolean(b.active),
  }));

  const savingsGoals: SavingsGoal[] = goalsRes.rows.map((g) => ({
    id: g.id,
    title: g.title,
    target_amount: num(g.target_amount),
    current_amount: num(g.current_amount),
    target_date: isoDateOnly(g.target_date),
    icon: g.icon || "🎯",
    color: g.color || "#5eead4",
    notes: g.notes || "",
  }));

  const feedbackItems: UserFeedbackItem[] = feedbackRes.rows.map((f) => ({
    id: f.id,
    kind: f.kind,
    title: f.title,
    description: f.description || "",
    page_context: f.page_context || "",
    status: f.status || "open",
    admin_reply: f.admin_reply || "",
    user_email: f.user_email || "",
    created_at:
      f.created_at instanceof Date ? f.created_at.toISOString() : String(f.created_at || ""),
  }));

  return {
    storageMode: "postgres",
    user,
    settings,
    accounts,
    ...splitTrackedLoans(allRecurringItems),
    commitments,
    transactions,
    categoryBudgets,
    savingsGoals,
    feedbackItems,
    readNotificationIds: readsRes.rows.map((r) => String(r.notification_id)),
  };
}
