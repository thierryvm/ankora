-- Ankora — Migration Production Multi-Utilisateurs & Row Level Security (Supabase)
-- À exécuter lors du passage en ligne public (chaque utilisateur est 100 % isolé au niveau du moteur PostgreSQL).

-- 0. Colonne administrateur sur public.users (pour l'accès exclusif aux retours utilisateurs)
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- 1. Ajout de la colonne propriétaire user_id liée à auth.users (Supabase Auth)
ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE recurring_items ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE commitment_phases ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE category_budgets ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE savings_goals ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE user_feedback ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Contraintes d'unicité par utilisateur (évite les collisions entre comptes distincts)
ALTER TABLE category_budgets DROP CONSTRAINT IF EXISTS category_budgets_category_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_category_budgets_user_category ON category_budgets(user_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_user_id ON app_settings(user_id);

-- 3. Index de performance et d'isolation
CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_user_id ON recurring_items(user_id);
CREATE INDEX IF NOT EXISTS idx_commitments_user_id ON commitments(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_category_budgets_user_id ON category_budgets(user_id);
CREATE INDEX IF NOT EXISTS idx_savings_goals_user_id ON savings_goals(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);

-- 4. Activation stricte du Row Level Security (ENABLE + FORCE) sur TOUTES les tables (métiers + authentification)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE user_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_passkeys FORCE ROW LEVEL SECURITY;
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE recurring_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_items FORCE ROW LEVEL SECURITY;
ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE commitments FORCE ROW LEVEL SECURITY;
ALTER TABLE commitment_phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE commitment_phases FORCE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions FORCE ROW LEVEL SECURITY;
ALTER TABLE category_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE category_budgets FORCE ROW LEVEL SECURITY;
ALTER TABLE savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_goals FORCE ROW LEVEL SECURITY;
ALTER TABLE user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_feedback FORCE ROW LEVEL SECURITY;

-- 5. Politiques d'étanchéité totale (InitPlan optimisé avec (select auth.uid()))
-- Tables d'authentification : strictement privées (0 accès anonyme PostgREST)
DROP POLICY IF EXISTS "users_own_profile" ON users;
CREATE POLICY "users_own_profile" ON users
  FOR SELECT USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "users_own_sessions" ON user_sessions;
CREATE POLICY "users_own_sessions" ON user_sessions
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_passkeys" ON user_passkeys;
CREATE POLICY "users_own_passkeys" ON user_passkeys
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_settings" ON app_settings;
CREATE POLICY "users_own_settings" ON app_settings
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_accounts" ON accounts;
CREATE POLICY "users_own_accounts" ON accounts
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_recurring" ON recurring_items;
CREATE POLICY "users_own_recurring" ON recurring_items
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_commitments" ON commitments;
CREATE POLICY "users_own_commitments" ON commitments
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_commitment_phases" ON commitment_phases;
CREATE POLICY "users_own_commitment_phases" ON commitment_phases
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_transactions" ON transactions;
CREATE POLICY "users_own_transactions" ON transactions
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_category_budgets" ON category_budgets;
CREATE POLICY "users_own_category_budgets" ON category_budgets
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_own_savings_goals" ON savings_goals;
CREATE POLICY "users_own_savings_goals" ON savings_goals
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- Un utilisateur lambda lit et crée UNIQUEMENT ses propres retours (jamais ceux des autres, jamais de modification de statut/réponse)
DROP POLICY IF EXISTS "users_read_own_feedback" ON user_feedback;
CREATE POLICY "users_read_own_feedback" ON user_feedback
  FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_create_own_feedback" ON user_feedback;
CREATE POLICY "users_create_own_feedback" ON user_feedback
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

-- Seul le compte administrateur (users.is_admin = TRUE) voit tous les retours, change le statut et répond
DROP POLICY IF EXISTS "admins_manage_all_feedback" ON user_feedback;
CREATE POLICY "admins_manage_all_feedback" ON user_feedback
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = (select auth.uid()) AND is_admin = TRUE
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = (select auth.uid()) AND is_admin = TRUE
    )
  );
