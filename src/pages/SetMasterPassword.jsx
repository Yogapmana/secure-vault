import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import {
  generateVerificationSalt,
  hashMasterPasswordForVerification,
  deriveMasterKey,
  generateVaultKey,
  encryptVaultKey,
} from "../lib/crypto";
import {
  Lock,
  Eye,
  EyeOff,
  Shield,
  CheckCircle,
  LogOut,
  AlertTriangle,
} from "lucide-react";

export default function SetMasterPassword({ session, onComplete }) {
  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const handleBackToLogin = async () => {
    try {
      sessionStorage.removeItem("vault_failed_attempts");
      sessionStorage.removeItem("vault_lockout_until");
    } catch {
      // ignore
    }
    await supabase.auth.signOut();
  };

  const handleResetVault = async () => {
    setLoading(true);
    setError("");
    try {
      // 1. Delete all passwords
      const { error: passError } = await supabase
        .from("passwords")
        .delete()
        .eq("user_id", session.user.id);

      if (passError) throw passError;

      // 2. Delete all categories
      const { error: catError } = await supabase
        .from("categories")
        .delete()
        .eq("user_id", session.user.id);

      if (catError) throw catError;

      // 3. Clear user_metadata cryptographic values
      const { error: metaError } = await supabase.auth.updateUser({
        data: {
          master_password_hash: null,
          master_password_salt: null,
          encrypted_vault_key: null,
        }
      });
      if (metaError) throw metaError;

      setError(
        "Vault reset successfully. Please try setting your master password again.",
      );
      setShowResetConfirm(false);
    } catch (err) {
      console.error(err);
      setError("Failed to reset vault. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (masterPassword.length < 12) {
      setError("Master Password must be at least 12 characters long");
      return;
    }
    if (masterPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      // Derive a salted PBKDF2 verification hash — replaces bare SHA-256
      const saltBase64 = generateVerificationSalt();
      const masterPasswordHash = await hashMasterPasswordForVerification(
        masterPassword,
        saltBase64,
      );

      // Generate Vault Key, encrypt it with Master Key
      const vaultKey = await generateVaultKey();
      const masterKey = await deriveMasterKey(
        masterPassword,
        session.user.email,
      );
      const encryptedVaultKeyBase64 = await encryptVaultKey(
        vaultKey,
        masterKey,
      );

      // Store hash, salt, and encrypted vault key directly in Supabase Auth user_metadata
      // This completely bypasses the RLS (Row-Level Security) database errors on user_profiles
      const { error } = await supabase.auth.updateUser({
        data: {
          master_password_hash: masterPasswordHash,
          master_password_salt: saltBase64,
          encrypted_vault_key: encryptedVaultKeyBase64,
        }
      });

      if (error) {
        throw error;
      }

      onComplete(vaultKey);
    } catch (err) {
      console.error("Set Master Password Error:", err);
      setError(`Failed to set master password: ${err.message || "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-green-600 rounded-full mb-4">
            <CheckCircle size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Account Ready</h1>
          <p className="text-gray-400 text-sm">
            Set your Master Password to secure your vault
          </p>
        </div>

        {/* Warning Box */}
        <div className="bg-yellow-900/20 border border-yellow-700/50 rounded-lg p-4 mb-6">
          <p className="text-yellow-200 text-sm">
            <strong>⚠️ Important:</strong> This password is NEVER stored on the
            server. If you forget it, you will lose access to all your saved
            passwords.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              <Lock size={14} className="inline mr-1" />
              Master Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                placeholder="At least 12 characters"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              <Lock size={14} className="inline mr-1" />
              Confirm Master Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              placeholder="Re-enter your master password"
              required
            />
          </div>

          {/* Error Message */}
          {error && (
            <div
              className={`border rounded-lg p-3 ${error.includes("successfully") ? "bg-green-900/20 border-green-700/50 text-green-300" : "bg-red-900/20 border-red-700/50 text-red-300"}`}
            >
              <p className="text-sm">{error}</p>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Shield size={18} />
            {loading ? "Setting up..." : "Secure My Vault"}
          </button>

          {/* Back to Login */}
          <button
            type="button"
            onClick={handleBackToLogin}
            className="w-full mt-2 text-gray-400 hover:text-white text-sm flex items-center justify-center gap-2 py-2 rounded-lg hover:bg-gray-700 transition-colors"
          >
            <LogOut size={15} />
            Back to Login
          </button>
        </form>

        {/* Reset Vault Section for Stuck Users */}
        <div className="mt-8 pt-6 border-t border-gray-700 text-center">
          {showResetConfirm ? (
            <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 text-left">
              <div className="flex items-start gap-3 mb-3">
                <AlertTriangle
                  size={24}
                  className="text-red-400 shrink-0 mt-1"
                />
                <p className="text-red-200 text-sm font-semibold">
                  Are you absolutely sure? This will PERMANENTLY DELETE all your
                  passwords and categories. This action cannot be undone.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-medium py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResetVault}
                  disabled={loading}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white font-medium py-2 rounded-lg transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
                >
                  {loading ? "Deleting..." : "Yes, Delete Data"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-gray-500 text-xs mb-2">
                Experiencing errors saving your password? You might have
                corrupted legacy data.
              </p>
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="text-red-400 hover:text-red-300 text-sm underline transition-colors"
              >
                Reset Vault (Deletes All Old Data)
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-gray-500 text-xs mt-6">
          🔒 Zero-knowledge encryption. Your data stays private.
        </p>
      </div>
    </div>
  );
}
