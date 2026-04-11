-- SecureVault Database Schema
-- Run this SQL in your Supabase SQL Editor
-- Note: Skip tables that already exist in your database

-- 1. Create user_profiles table for master password verification
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  master_password_hash TEXT NOT NULL,
  master_password_salt TEXT,
  encrypted_vault_key TEXT, -- NEW: Vault Key encrypted with Master Key
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- MIGRATION: Add encrypted_vault_key to existing user_profiles
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS encrypted_vault_key TEXT;

-- 2. Add missing columns to passwords table (if they don't exist)
ALTER TABLE passwords ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE passwords ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE passwords ADD COLUMN IF NOT EXISTS encrypted_data TEXT; -- NEW: Cipher string for Zero-Knowledge

-- MIGRATION: PBKDF2 verification-hash upgrade (replaces bare SHA-256)
-- This column stores the per-user random salt used by PBKDF2-HMAC-SHA256
-- (100 000 iterations, 256-bit output) when hashing the master password for
-- verification purposes.  It is NOT the same salt used for AES-GCM encryption
-- of vault items — each vault item still generates its own independent salt.
--
-- Upgrade path for existing rows:
--   Rows where master_password_salt IS NULL were created before this migration
--   and their master_password_hash is a plain hex-encoded SHA-256 digest.
--   Those users MUST reset their master password (re-register or contact
--   support) before they can unlock their vault.  The application enforces
--   this guard in VaultUnlock.jsx: if no salt is present the unlock is
--   blocked with an instructional error message.
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS master_password_salt TEXT;

-- 2. Create categories table (if it doesn't exist)
CREATE TABLE IF NOT EXISTS categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT DEFAULT 'folder',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, name)
);

-- 3. Create password_history table for version tracking
CREATE TABLE IF NOT EXISTS password_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  password_id UUID REFERENCES passwords(id) ON DELETE CASCADE NOT NULL,
  encrypted_password TEXT NOT NULL,
  changed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Enable Row Level Security
ALTER TABLE passwords ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_history ENABLE ROW LEVEL SECURITY;

-- 4. Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can view own passwords" ON passwords;
DROP POLICY IF EXISTS "Users can insert own passwords" ON passwords;
DROP POLICY IF EXISTS "Users can update own passwords" ON passwords;
DROP POLICY IF EXISTS "Users can delete own passwords" ON passwords;
DROP POLICY IF EXISTS "Users can view own categories" ON categories;
DROP POLICY IF EXISTS "Users can insert own categories" ON categories;
DROP POLICY IF EXISTS "Users can update own categories" ON categories;
DROP POLICY IF EXISTS "Users can delete own categories" ON categories;

-- 5. Create RLS Policies for user_profiles
CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
  ON user_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE USING (auth.uid() = user_id);

-- 6. Create RLS Policies for passwords
CREATE POLICY "Users can view own passwords"
  ON passwords FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own passwords"
  ON passwords FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own passwords"
  ON passwords FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own passwords"
  ON passwords FOR DELETE
  USING (auth.uid() = user_id);

-- 7. Create RLS Policies for categories
CREATE POLICY "Users can view own categories"
  ON categories FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own categories"
  ON categories FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own categories"
  ON categories FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own categories"
  ON categories FOR DELETE
  USING (auth.uid() = user_id);

-- 8. Create RLS Policies for password_history
-- Note: password_history doesn't have user_id directly, so we check via passwords table
CREATE POLICY "Users can view own password history"
  ON password_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM passwords
      WHERE passwords.id = password_history.password_id
      AND passwords.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own password history"
  ON password_history FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM passwords
      WHERE passwords.id = password_history.password_id
      AND passwords.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete own password history"
  ON password_history FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM passwords
      WHERE passwords.id = password_history.password_id
      AND passwords.user_id = auth.uid()
    )
  );

-- 9. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_passwords_user_id ON passwords(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);
CREATE INDEX IF NOT EXISTS idx_passwords_category ON passwords(category);
CREATE INDEX IF NOT EXISTS idx_password_history_password_id ON password_history(password_id);

-- 10. Create updated_at trigger (with secure search_path)
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_passwords_updated_at ON passwords;

CREATE TRIGGER update_passwords_updated_at
  BEFORE UPDATE ON passwords
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
