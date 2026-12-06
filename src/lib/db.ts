import { Pool, types } from "pg";
import { getSessionCookie } from "./auth";
import { todayBrusselsIso } from "./budget";
import { decryptSensitiveField, hashSessionToken } from "./crypto";
import { createInitialFallbackState } from "./seed-fallback";

// Conserver les colonnes PostgreSQL DATE (OID 1082) en chaîne brute "YYYY-MM-DD"
// pour éviter tout décalage -1 jour entre minuit CET/CEST et UTC.
types.setTypeParser(1082, (val: string) => val);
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

declare global {
  // eslint-disable-next-line no-var
  var __ankoraPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __ankoraMemory: BootstrapPayload | undefined;
  // eslint-disable-next-line no-var
  var __ankoraFeatureTablesReady: boolean | undefined;
}

const DEFAULT_DB_URL =
  process.env.DATABASE_URL || "postgresql://ankora:ankora_local_dev@localhost:5440/ankora";

export function getPool(): Pool {
  if (!globalThis.__ankoraPool) {
    globalThis.__ankoraPool = new Pool({
      connectionString: DEFAULT_DB_URL,
      connectionTimeoutMillis: 1500,
      idleTimeoutMillis: 15000,
      max: 8,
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

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const configured = (process.env.ANKORA_ADMIN_EMAIL || "thierry@ankora.be")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(email.trim().toLowerCase());
}

export async function ensureFeatureTables(): Promise<void> {
  if (globalThis.__ankoraFeatureTablesReady) return;
  const pool = getPool();
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS category_budgets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      category TEXT UNIQUE NOT NULL,
      monthly_limit NUMERIC(12, 2) NOT NULL CHECK (monthly_limit > 0),
      color TEXT NOT NULL DEFAULT '#2dd4bf',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS savings_goals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      title TEXT NOT NULL,
      target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
      current_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (current_amount >= 0),
      target_date DATE,
      icon TEXT NOT NULL DEFAULT '🎯',
      color TEXT NOT NULL DEFAULT '#2dd4bf',
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS user_feedback (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      kind TEXT NOT NULL CHECK (kind IN ('bug', 'suggestion', 'coherence', 'question')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      page_context TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
      admin_reply TEXT NOT NULL DEFAULT '',
      user_email TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    UPDATE category_budgets SET category = 'Restos & Sorties' WHERE category = 'Resto & Loisirs'
      AND NOT EXISTS (SELECT 1 FROM category_budgets WHERE category = 'Restos & Sorties');
    INSERT INTO category_budgets (category, monthly_limit, color) VALUES
      ('Courses', 350.00, '#5eead4'),
      ('Restos & Sorties', 120.00, '#7aa2f7'),
      ('Carburant & Mobilité', 150.00, '#d4a853')
    ON CONFLICT (category) DO NOTHING;
  `);
  await pool.query(`
    INSERT INTO savings_goals (title, target_amount, current_amount, target_date, icon, color, notes)
    SELECT 'Fonds d''urgence (3 mois)', 3000.00, 1200.00, '2027-12-31', '🛡️', '#5eead4', 'Matelas de sécurité prioritaire'
    WHERE NOT EXISTS (SELECT 1 FROM savings_goals);
  `);
  const adminEmails = (process.env.ANKORA_ADMIN_EMAIL || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (adminEmails.length > 0) {
    await pool.query(
      `UPDATE users SET is_admin = TRUE WHERE LOWER(email) = ANY($1::text[])`,
      [adminEmails]
    );
  }
  globalThis.__ankoraFeatureTablesReady = true;
}

export async function loadBootstrapData(overrideUserId?: string): Promise<BootstrapPayload> {
  try {
    const pool = getPool();
    await ensureFeatureTables();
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
    ] = await Promise.all([
      pool.query("SELECT * FROM app_settings LIMIT 1"),
      pool.query("SELECT * FROM accounts ORDER BY sort_order ASC, name ASC, id ASC"),
      pool.query("SELECT * FROM recurring_items ORDER BY kind ASC, due_day ASC, title ASC, id ASC"),
      pool.query("SELECT * FROM commitments ORDER BY title ASC, id ASC"),
      pool.query("SELECT * FROM commitment_phases ORDER BY phase_order ASC, id ASC"),
      pool.query(
        `SELECT * FROM (
           (SELECT * FROM transactions ORDER BY occurred_on DESC, created_at DESC, id DESC LIMIT 2000)
           UNION
           (SELECT * FROM transactions WHERE tax_category IS NOT NULL)
         ) AS t
         ORDER BY occurred_on DESC, created_at DESC, id DESC`
      ),
      pool.query("SELECT * FROM category_budgets ORDER BY monthly_limit DESC, category ASC"),
      pool.query("SELECT * FROM savings_goals ORDER BY created_at ASC, title ASC"),
      pool.query("SELECT * FROM user_feedback ORDER BY created_at DESC LIMIT 50"),
    ]);

    const rawSettings = settingsRes.rows[0];
    const settings: AppSettings = rawSettings
      ? {
          id: rawSettings.id,
          app_name: rawSettings.app_name,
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

    const recurringItems: RecurringItem[] = recurringRes.rows.map((r) => ({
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
    }));

    const token = overrideUserId ? null : await getSessionCookie();
    let user: UserProfile | null = createInitialFallbackState().user;
    if (overrideUserId) {
      const uRes = await pool.query(
        `SELECT id, email, display_name, is_admin, passkey_enabled, mfa_enabled, enabled_modules
         FROM users WHERE id = $1 LIMIT 1`,
        [overrideUserId]
      );
      if (uRes.rows[0]) {
        const u = uRes.rows[0];
        user = {
          id: u.id,
          email: u.email,
          display_name: u.display_name,
          is_admin: Boolean(u.is_admin) || isAdminEmail(u.email),
          passkey_enabled: Boolean(u.passkey_enabled),
          mfa_enabled: Boolean(u.mfa_enabled),
          enabled_modules: u.enabled_modules ?? {
            taxes: true,
            commitments: true,
            lissage: true,
            csvImport: true,
          },
        };
      }
    } else if (token) {
      const hashedToken = hashSessionToken(token);
      const sessRes = await pool.query(
        `SELECT u.id, u.email, u.display_name, u.is_admin, u.passkey_enabled, u.mfa_enabled, u.enabled_modules
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE (s.token = $1 OR s.token = $2) AND s.expires_at > NOW()
         LIMIT 1`,
        [hashedToken, token]
      );
      if (sessRes.rows[0]) {
        const u = sessRes.rows[0];
        user = {
          id: u.id,
          email: u.email,
          display_name: u.display_name,
          is_admin: Boolean(u.is_admin) || isAdminEmail(u.email),
          passkey_enabled: Boolean(u.passkey_enabled),
          mfa_enabled: Boolean(u.mfa_enabled),
          enabled_modules: u.enabled_modules ?? {
            taxes: true,
            commitments: true,
            lissage: true,
            csvImport: true,
          },
        };
      }
    } else {
      const anyUser = await pool.query(
        `SELECT id, email, display_name, is_admin, passkey_enabled, mfa_enabled, enabled_modules FROM users ORDER BY created_at ASC LIMIT 1`
      );
      if (anyUser.rows[0]) {
        const u = anyUser.rows[0];
        user = {
          id: u.id,
          email: u.email,
          display_name: u.display_name,
          is_admin: Boolean(u.is_admin) || isAdminEmail(u.email),
          passkey_enabled: Boolean(u.passkey_enabled),
          mfa_enabled: Boolean(u.mfa_enabled),
          enabled_modules: u.enabled_modules ?? {
            taxes: true,
            commitments: true,
            lissage: true,
            csvImport: true,
          },
        };
      }
    }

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

    // Isolation stricte : l'administrateur voit tous les retours, un utilisateur lambda ne voit QUE les siens
    const viewerIsAdmin = Boolean(user?.is_admin);
    const viewerEmailLower = (user?.email || "").trim().toLowerCase();
    const feedbackItems: UserFeedbackItem[] = feedbackRes.rows
      .map((f) => ({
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
      }))
      .filter((f) => viewerIsAdmin || (viewerEmailLower !== "" && f.user_email.trim().toLowerCase() === viewerEmailLower));

    return {
      storageMode: "postgres",
      user,
      settings,
      accounts,
      recurringItems,
      commitments,
      transactions,
      categoryBudgets,
      savingsGoals,
      feedbackItems,
    };
  } catch {
    return getMemoryStore();
  }
}
