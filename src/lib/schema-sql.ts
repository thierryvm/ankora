/**
 * Everything that db/init.sql does not create. Safe to run again: each change checks first.
 * It runs only when this text changes (see schema.ts), never at every start.
 */
export const SCHEMA_SQL = `
    CREATE TABLE IF NOT EXISTS schema_state (version TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    ALTER TABLE schema_state ENABLE ROW LEVEL SECURITY;

    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret_encrypted TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_verified_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_used_step BIGINT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_backup_codes JSONB NOT NULL DEFAULT '[]'::jsonb;

    -- Accounts that exist before this column are trusted; new ones start unverified.
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT FALSE;

    CREATE TABLE IF NOT EXISTS auth_throttle (
      key_hash TEXT PRIMARY KEY,
      attempts INT NOT NULL,
      reset_at TIMESTAMPTZ NOT NULL
    );
    ALTER TABLE auth_throttle ENABLE ROW LEVEL SECURITY;

    CREATE TABLE IF NOT EXISTS user_passkeys (
      id TEXT PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      public_key BYTEA NOT NULL,
      counter BIGINT NOT NULL DEFAULT 0,
      device_name TEXT NOT NULL DEFAULT 'Appareil',
      transports JSONB NOT NULL DEFAULT '[]'::jsonb,
      backed_up BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_user_passkeys_user_id ON user_passkeys(user_id);

    CREATE TABLE IF NOT EXISTS category_budgets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      monthly_limit NUMERIC(12, 2) NOT NULL CHECK (monthly_limit > 0),
      color TEXT NOT NULL DEFAULT '#2dd4bf',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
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
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('bug', 'suggestion', 'coherence', 'question')),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      page_context TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
      admin_reply TEXT NOT NULL DEFAULT '',
      user_email TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Isolation multi-utilisateurs (user_id sur toutes les tables métier)
    ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE accounts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE recurring_items ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE commitments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE commitment_phases ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE transactions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE category_budgets ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE savings_goals ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE user_feedback ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

    -- Whether a transaction changed the balances. Older rows only said so in their notes.
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'transactions'::regclass AND attname = 'balance_applied' AND NOT attisdropped
      ) THEN
        ALTER TABLE transactions ADD COLUMN balance_applied BOOLEAN NOT NULL DEFAULT TRUE;
        UPDATE transactions SET balance_applied = FALSE
        WHERE notes ILIKE '%soldes inchang%' OR notes ILIKE '%soldes et jauges inchang%'
           OR notes ILIKE '%déjà inclus dans les soldes%' OR notes ILIKE '%deja inclus dans les soldes%';
      END IF;
    END $$;
    -- The bill that a transaction pays, so that one payment never settles two bills.
    ALTER TABLE transactions ADD COLUMN IF NOT EXISTS recurring_item_id UUID REFERENCES recurring_items(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS idx_transactions_recurring_item ON transactions(recurring_item_id);

    -- Month of the last payment (YYYY-MM) when a monthly bill is a loan.
    ALTER TABLE recurring_items ADD COLUMN IF NOT EXISTS loan_end_month TEXT
      CHECK (loan_end_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
    -- A loan paid by someone else: followed, never counted.
    ALTER TABLE recurring_items ADD COLUMN IF NOT EXISTS tracked_only BOOLEAN NOT NULL DEFAULT FALSE;
    -- First month whose tick counts: the one in which the loan was entered. All older loans date from 2026-12.
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'recurring_items'::regclass AND attname = 'loan_followed_from' AND NOT attisdropped
      ) THEN
        ALTER TABLE recurring_items ADD COLUMN loan_followed_from TEXT
          CHECK (loan_followed_from ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
        UPDATE recurring_items SET loan_followed_from = '2026-12' WHERE loan_end_month IS NOT NULL;
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS request_log (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, request_id)
    );
    ALTER TABLE request_log ENABLE ROW LEVEL SECURITY;

    -- Reminders already read, kept with the account so that every device agrees.
    CREATE TABLE IF NOT EXISTS notification_reads (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notification_id TEXT NOT NULL,
      read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, notification_id)
    );
    ALTER TABLE notification_reads ENABLE ROW LEVEL SECURITY;

    -- Autoriser le rôle Portefeuille Espèces ('cash') sur les bases existantes
    ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_role_check;
    ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('main', 'savings', 'daily', 'cash', 'other'));

    -- Contraintes d'unicité par utilisateur (remplace l'ancienne contrainte globale)
    ALTER TABLE category_budgets DROP CONSTRAINT IF EXISTS category_budgets_category_key;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_category_budgets_user_category ON category_budgets(user_id, category);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_user_id ON app_settings(user_id);

    CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
    CREATE INDEX IF NOT EXISTS idx_recurring_user_id ON recurring_items(user_id);
    CREATE INDEX IF NOT EXISTS idx_commitments_user_id ON commitments(user_id);
    CREATE INDEX IF NOT EXISTS idx_commitment_phases_user_id ON commitment_phases(user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_category_budgets_user_id ON category_budgets(user_id);
    CREATE INDEX IF NOT EXISTS idx_savings_goals_user_id ON savings_goals(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
`;
