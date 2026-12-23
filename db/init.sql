-- Ankora — Schéma PostgreSQL 16 (100 % compatible Supabase)
-- Exécuté automatiquement par Docker au premier démarrage, ou prêt à copier dans le SQL Editor de Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. Utilisateurs & sessions (prêt pour migration vers Supabase Auth + Passkeys / MFA)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Utilisateur',
  password_hash TEXT NOT NULL,
  passkey_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  enabled_modules JSONB NOT NULL DEFAULT '{"taxes": true, "commitments": true, "lissage": true, "csvImport": true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Paramètres globaux (nom modifiable, thème, objectif d'épargne)
CREATE TABLE IF NOT EXISTS app_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_name TEXT NOT NULL DEFAULT 'Ankora',
  currency TEXT NOT NULL DEFAULT 'EUR',
  theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light')),
  savings_target_mode TEXT NOT NULL DEFAULT 'smart' CHECK (savings_target_mode IN ('smart', 'fixed', 'percent')),
  savings_target_amount NUMERIC(12, 2) NOT NULL DEFAULT 250.00,
  savings_target_percent NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  living_floor_amount NUMERIC(12, 2) NOT NULL DEFAULT 600.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Comptes bancaires (Belfius Principal, Belfius Épargne avec double poche, Revolut vie courante, etc.)
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('main', 'savings', 'daily', 'cash', 'other')),
  institution TEXT NOT NULL DEFAULT '',
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  color TEXT NOT NULL DEFAULT '#14b8a6',
  card_network TEXT NOT NULL DEFAULT 'bancontact',
  card_tier TEXT NOT NULL DEFAULT 'classic',
  iban TEXT NOT NULL DEFAULT '',
  card_last4 TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Flux récurrents : rentrées, factures mensuelles et charges périodiques lissées (provisions)
CREATE TABLE IF NOT EXISTS recurring_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'fixed_bill', 'smoothed_provision')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  frequency TEXT NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'semiannual', 'annual')),
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  provision_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  provisioned_so_far NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  due_day INT NOT NULL DEFAULT 1 CHECK (due_day BETWEEN 1 AND 31),
  next_due_date DATE,
  category TEXT NOT NULL DEFAULT 'Autre',
  tax_category TEXT,
  paid_months TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Crédits & Engagements modulables (ex. Plan d'apurement SPF Finances Belgique)
CREATE TABLE IF NOT EXISTS commitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  creditor TEXT NOT NULL,
  commitment_type TEXT NOT NULL CHECK (commitment_type IN ('tax_plan', 'loan', 'installment')),
  total_initial NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  remaining_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  tax_category TEXT,
  renegotiable BOOLEAN NOT NULL DEFAULT TRUE,
  review_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  paid_months TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Paliers d'un engagement (ex. 100 €/mois x 6 mois puis solde final renégociable)
CREATE TABLE IF NOT EXISTS commitment_phases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  phase_order INT NOT NULL DEFAULT 1,
  label TEXT NOT NULL,
  monthly_amount NUMERIC(12, 2) NOT NULL CHECK (monthly_amount >= 0),
  months_count INT NOT NULL DEFAULT 1 CHECK (months_count >= 1),
  months_paid INT NOT NULL DEFAULT 0 CHECK (months_paid >= 0),
  start_date DATE,
  is_balloon_balance BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Journal des dépenses réelles, virements internes et justificatifs fiscaux
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  to_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'Vie courante',
  tax_category TEXT,
  tax_year INT NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INT,
  receipt_label TEXT,
  occurred_on DATE NOT NULL DEFAULT CURRENT_DATE,
  is_provision_transfer BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Enveloppes mensuelles par catégorie variable (Courses, Loisirs, Carburant…)
CREATE TABLE IF NOT EXISTS category_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT UNIQUE NOT NULL,
  monthly_limit NUMERIC(12, 2) NOT NULL CHECK (monthly_limit > 0),
  color TEXT NOT NULL DEFAULT '#2dd4bf',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Projets d'épargne / Cagnottes (Fonds d'urgence, Vacances, Auto…)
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

-- 9. Retours utilisateurs (bugs, cohérence interface, suggestions & support)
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

CREATE INDEX IF NOT EXISTS idx_recurring_kind ON recurring_items(kind);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(occurred_on DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_tax ON transactions(tax_year, tax_category);
CREATE INDEX IF NOT EXISTS idx_commitment_phases_parent ON commitment_phases(commitment_id, phase_order);

-- Jeu de démonstration (Belgique) : personnes, factures et montants INVENTÉS.
-- Dépôt public : ne jamais y mettre de vrais montants (vérifié par tests/no-real-data.test.mjs).
-- Inséré uniquement si la base est vide.
DO $$
DECLARE
  acc_main UUID := '11111111-1111-4111-8111-111111111101';
  acc_sav  UUID := '11111111-1111-4111-8111-111111111102';
  acc_rev  UUID := '11111111-1111-4111-8111-111111111103';
  acc_res  UUID := '11111111-1111-4111-8111-111111111104';
  com_spf  UUID := '22222222-2222-4222-8222-222222222201';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_settings) THEN
    INSERT INTO app_settings (app_name, currency, theme, savings_target_mode, savings_target_amount, savings_target_percent, living_floor_amount)
    VALUES ('Ankora', 'EUR', 'dark', 'smart', 250.00, 10.00, 600.00);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM accounts) THEN
    INSERT INTO accounts (id, name, role, institution, balance, color, sort_order) VALUES
      (acc_main, 'Belfius Principal', 'main',    'Belfius', 1850.00, '#C8102E', 1),
      (acc_sav,  'Belfius Épargne',   'savings', 'Belfius', 2200.00, '#14b8a6', 2),
      (acc_rev,  'Revolut',           'daily',   'Revolut',  320.00, '#0075EB', 3),
      (acc_res,  'Compte Réserve',    'other',   'Secondaire', 300.00, '#ffd60a', 4);

    INSERT INTO recurring_items
      (title, kind, amount, frequency, account_id, provision_account_id, provisioned_so_far, due_day, next_due_date, category, tax_category, paid_months, notes)
    VALUES
      -- Rentrée
      ('Salaire net', 'income', 2400.00, 'monthly', acc_main, NULL, 0, 28, '2026-12-28', 'Revenus', NULL, ARRAY['2026-12'], 'Exemple de rentrée principale'),

      -- 13 factures mensuelles d'exemple (total 1 270,00 €/mois)
      ('Loyer', 'fixed_bill', 650.00, 'monthly', acc_main, NULL, 0, 1, '2026-12-01', 'Logement & Énergie', NULL, ARRAY['2026-12'], 'Échéance du 1er'),
      ('Charges (immeuble)', 'fixed_bill', 90.00, 'monthly', acc_main, NULL, 0, 1, '2026-12-01', 'Logement & Énergie', NULL, ARRAY['2026-12'], 'Charges communes'),
      ('Épargne-pension', 'fixed_bill', 80.00, 'monthly', acc_main, NULL, 0, 1, '2026-12-01', 'Impôts & Admin', 'epargne_pension', ARRAY['2026-12'], 'Cadre X (1361) · exemple de versement déductible'),
      ('Frais bancaires', 'fixed_bill', 5.00, 'monthly', acc_main, NULL, 0, 4, '2026-12-04', 'Impôts & Admin', NULL, ARRAY['2026-12'], 'Pack compte bancaire'),
      ('Internet + mobile', 'fixed_bill', 70.00, 'monthly', acc_main, NULL, 0, 4, '2026-12-04', 'Télécom & Abos', NULL, ARRAY['2026-12'], 'Abonnement télécom'),
      ('Assurance auto', 'fixed_bill', 60.00, 'monthly', acc_main, NULL, 0, 5, '2026-12-05', 'Carburant & Mobilité', NULL, ARRAY['2026-12'], 'Prime mensuelle'),
      ('Mutuelle', 'fixed_bill', 15.00, 'monthly', acc_main, NULL, 0, 9, '2026-12-09', 'Santé', NULL, '{}', 'Cotisation mutuelle'),
      ('Streaming vidéo', 'fixed_bill', 10.00, 'monthly', acc_main, NULL, 0, 9, '2026-12-09', 'Télécom & Abos', NULL, '{}', 'Abonnement mensuel'),
      ('Assurance familiale', 'fixed_bill', 20.00, 'monthly', acc_main, NULL, 0, 10, '2026-12-10', 'Impôts & Admin', NULL, '{}', 'Prime mensuelle'),
      ('Assurance hospitalisation', 'fixed_bill', 25.00, 'monthly', acc_main, NULL, 0, 12, '2026-12-12', 'Santé', NULL, '{}', 'Assurance complémentaire'),
      ('Électricité', 'fixed_bill', 55.00, 'monthly', acc_main, NULL, 0, 15, '2026-12-15', 'Logement & Énergie', NULL, ARRAY['2026-12'], 'Acompte mensuel'),
      ('Musique en ligne', 'fixed_bill', 10.00, 'monthly', acc_main, NULL, 0, 15, '2026-12-15', 'Télécom & Abos', NULL, '{}', 'Abonnement mensuel'),
      ('Crédit voiture', 'fixed_bill', 180.00, 'monthly', acc_main, NULL, 0, 15, '2026-12-15', 'Carburant & Mobilité', NULL, '{}', 'Mensualité auto'),

      -- 5 factures périodiques lissées d'exemple (effort lissé : 60,00 €/mois)
      ('Eau', 'smoothed_provision', 60.00, 'quarterly', acc_main, acc_sav, 20.00, 15, '2027-02-15', 'Logement & Énergie', NULL, '{}', 'Trimestriel — 20,00 €/mois lissés'),
      ('Taxe égout', 'smoothed_provision', 60.00, 'annual', acc_main, acc_sav, 45.00, 1, '2027-03-01', 'Impôts & Admin', NULL, '{}', 'Annuel — 5,00 €/mois lissés'),
      ('Taxe déchets', 'smoothed_provision', 120.00, 'annual', acc_main, acc_sav, 90.00, 10, '2027-03-10', 'Impôts & Admin', NULL, '{}', 'Annuel — 10,00 €/mois lissés'),
      ('Abonnement logiciel', 'smoothed_provision', 60.00, 'annual', acc_main, acc_sav, 40.00, 1, '2027-04-01', 'Télécom & Abos', NULL, '{}', 'Annuel — 5,00 €/mois lissés'),
      ('Taxe de circulation', 'smoothed_provision', 240.00, 'annual', acc_main, acc_sav, 100.00, 3, '2027-07-03', 'Carburant & Mobilité', NULL, '{}', 'Annuel — 20,00 €/mois lissés');

    -- Plan d'apurement d'exemple (1 500 € : 6 × 100 € + solde final 900 € renégociable)
    INSERT INTO commitments
      (id, title, creditor, commitment_type, total_initial, remaining_balance, account_id, tax_category, renegotiable, review_date, status, paid_months, notes)
    VALUES
      (com_spf, 'Impôt SPF', 'SPF Finances Belgique', 'tax_plan', 1500.00, 1400.00, acc_main, 'impots_versements', TRUE, '2027-05-05', 'active', ARRAY['2026-12'], 'Échéancier d''exemple : 6 × 100 € + solde final 900 € renégociable');

    INSERT INTO commitment_phases
      (commitment_id, phase_order, label, monthly_amount, months_count, months_paid, start_date, is_balloon_balance)
    VALUES
      (com_spf, 1, 'Mensualités accordées (6 mois)', 100.00, 6, 1, '2026-12-05', FALSE),
      (com_spf, 2, 'Solde final (renégociable)',     900.00, 1, 0, '2027-06-05', TRUE);

    INSERT INTO transactions
      (title, amount, kind, account_id, to_account_id, category, tax_category, tax_year, receipt_label, occurred_on, is_provision_transfer, notes)
    VALUES
      ('Loyer décembre', 650.00, 'expense', acc_main, NULL, 'Logement & Énergie', NULL, 2026, NULL, '2026-12-01', FALSE, 'Virement mensuel'),
      ('Impôt SPF — Échéance 1/7', 100.00, 'expense', acc_main, NULL, 'Impôts & Admin', 'impots_versements', 2026, 'Preuve_SPF_dec_2026.pdf', '2026-12-05', FALSE, 'Plan d''apurement SPF'),
      ('Supermarché — Courses semaine', 85.00, 'expense', acc_rev, NULL, 'Courses', NULL, 2026, NULL, '2026-12-04', FALSE, 'Courses alimentaires'),
      ('Station-service — Plein essence', 60.00, 'expense', acc_main, NULL, 'Carburant & Mobilité', NULL, 2026, NULL, '2026-12-03', FALSE, 'Exemple'),
      ('Virement lissage & épargne', 310.00, 'transfer', acc_main, acc_sav, 'Provisions & Épargne', NULL, 2026, NULL, '2026-12-01', TRUE, '60 € provisions + 250 € épargne libre'),
      ('Virement vie courante', 600.00, 'transfer', acc_main, acc_rev, 'Vie courante', NULL, 2026, NULL, '2026-12-01', FALSE, 'Budget mensuel Revolut');
  END IF;
END $$;
