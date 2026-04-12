import { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { Lock, Eye, EyeOff, Shield, LogOut, AlertTriangle } from "lucide-react";
import SetMasterPassword from "./SetMasterPassword";
import {
  hashMasterPasswordForVerification,
  deriveMasterKey,
  decryptVaultKey,
} from "../lib/crypto";

export default function VaultUnlock({ session, onUnlock }) {
  const [masterPassword, setMasterPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasMasterPassword, setHasMasterPassword] = useState(null);
  const [failedAttempts, setFailedAttempts] = useState(() => {
    // Restore from sessionStorage on mount
    try {
      return parseInt(sessionStorage.getItem("vault_failed_attempts") || "0", 10);
    } catch {
      return 0;
    }
  });
  const [lockoutSeconds, setLockoutSeconds] = useState(() => {
    // Restore lockout timestamp from sessionStorage
    try {
      const lockoutUntil = sessionStorage.getItem("vault_lockout_until");
      if (lockoutUntil) {
        const remaining = Math.ceil((parseInt(lockoutUntil, 10) - Date.now()) / 1000);
        return Math.max(0, remaining);
      }
    } catch {
      // ignore
    }
    return 0;
  });
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Check if user has a master password hash stored
  useEffect(() => {
    const checkMasterPasswordSetup = async () => {
      // Get the freshest user data from GoTrue API to prevent stale token metadata
      const { data: { user }, error } = await supabase.auth.getUser();
      
      if (error || !user) {
        setError("Failed to verify vault setup. Please try again.");
        setHasMasterPassword(false); // Default to set master password screen
        return;
      }
      
      const meta = user.user_metadata || {};
      setHasMasterPassword(!!meta.master_password_hash);
    };

    checkMasterPasswordSetup();
  }, [session.user.id]);

  const handleMasterPasswordSet = (vaultKey) => {
    // Master password was just set and key derived, now unlock
    onUnlock(vaultKey);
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

      // Reset the local state to trigger SetMasterPassword view
      setHasMasterPassword(false);
      setShowResetConfirm(false);
    } catch (err) {
      console.error(err);
      setError("Failed to reset vault. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Persist lockout state to sessionStorage (survives page reload)
  useEffect(() => {
    try {
      if (failedAttempts > 0) {
        sessionStorage.setItem("vault_failed_attempts", String(failedAttempts));
      } else {
        sessionStorage.removeItem("vault_failed_attempts");
      }
    } catch {
      // sessionStorage unavailable — state still works in memory
    }
  }, [failedAttempts]);

  useEffect(() => {
    try {
      if (lockoutSeconds > 0) {
        const lockoutUntil = Date.now() + lockoutSeconds * 1000;
        sessionStorage.setItem("vault_lockout_until", String(lockoutUntil));
      } else {
        sessionStorage.removeItem("vault_lockout_until");
      }
    } catch {
      // sessionStorage unavailable
    }
  }, [lockoutSeconds]);

  // Countdown timer for lockout
  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setInterval(() => {
        setLockoutSeconds((prev) => {
          if (prev <= 1) {
            setFailedAttempts(0);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [lockoutSeconds]);

  // Show set master password screen if no profile exists
  if (hasMasterPassword === false) {
    return (
      <SetMasterPassword
        session={session}
        onComplete={handleMasterPasswordSet}
      />
    );
  }

  if (hasMasterPassword === null) {
    return (
      <div className="min-h-screen bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
        <div className="text-center">
          {error ? (
            <>
              <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-4 mb-4 max-w-sm">
                <p className="text-red-300 text-sm">{error}</p>
              </div>
              <button
                onClick={() => supabase.auth.signOut()}
                className="text-gray-400 hover:text-white text-sm underline transition-colors"
              >
                Back to Login
              </button>
            </>
          ) : (
            <>
              <div className="w-16 h-16 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-400">Loading vault...</p>
            </>
          )}
        </div>
      </div>
    );
  }

  const handleBackToLogin = async () => {
    await supabase.auth.signOut();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // Check if locked out
    if (lockoutSeconds > 0) {
      setError(
        `Too many failed attempts. Wait ${lockoutSeconds}s to try again.`,
      );
      return;
    }

    setLoading(true);

    try {
      // Get the freshest metadata straight from Auth
      const { data: { user }, error } = await supabase.auth.getUser();

      if (error || !user) {
        throw new Error("Failed to retrieve vault data");
      }

      const meta = user.user_metadata || {};

      if (!meta.master_password_salt || !meta.encrypted_vault_key) {
        throw new Error(
          "Legacy account detected. Please click 'Reset Vault' to upgrade to Zero-Knowledge architecture.",
        );
      }

      // Hash entered password using PBKDF2
      const enteredPasswordHash = await hashMasterPasswordForVerification(
        masterPassword,
        meta.master_password_salt,
      );

      // Compare hashes
      if (enteredPasswordHash === meta.master_password_hash) {
        // Correct password! Now derive MK and decrypt VK
        const masterKey = await deriveMasterKey(
          masterPassword,
          session.user.email,
        );
        const vaultKey = await decryptVaultKey(
          meta.encrypted_vault_key,
          masterKey,
        );

        setFailedAttempts(0);
        setLockoutSeconds(0);
        // Clear persisted lockout data
        try {
          sessionStorage.removeItem("vault_failed_attempts");
          sessionStorage.removeItem("vault_lockout_until");
        } catch {
          // ignore
        }
        onUnlock(vaultKey); // Pass the AES-GCM Vault Key to the Dashboard
      } else {
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);

        // Exponential backoff: 3 attempts → 5s, 4 → 15s, 5 → 30s, 6+ → 60s
        let lockout = 0;
        if (newAttempts >= 6) lockout = 60;
        else if (newAttempts === 5) lockout = 30;
        else if (newAttempts === 4) lockout = 15;
        else if (newAttempts === 3) lockout = 5;

        if (lockout > 0) {
          setLockoutSeconds(lockout);
          setError(`Too many failed attempts. Wait ${lockout}s to try again.`);
        } else {
          setError(
            `Incorrect master password. (${3 - newAttempts} attempts left)`,
          );
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to unlock vault. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl p-8 w-full max-w-md">
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-purple-600 rounded-full mb-4">
            <Shield size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">SecureVault</h1>
          <p className="text-gray-400">Enter your Master Password to unlock</p>
        </div>

        {/* Warning Box */}
        <div className="bg-yellow-900/20 border border-yellow-700/50 rounded-lg p-4 mb-6">
          <p className="text-yellow-200 text-sm">
            <strong>⚠️ Important:</strong> Your Master Password is never stored
            on the server. If you forget it, you will lose access to all your
            saved passwords.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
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
                placeholder="Enter your master password"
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

          {/* Error Message */}
          {error && (
            <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-3">
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading || !masterPassword}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Lock size={18} />
            {loading ? "Verifying..." : "Unlock Vault"}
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

        {/* Reset Vault Section */}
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
                  passwords, categories, and history. This action cannot be
                  undone.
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
                  {loading ? "Deleting..." : "Yes, Delete Everything"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-gray-500 text-xs mb-2">
                Forgot your password or need to upgrade a legacy account?
              </p>
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="text-red-400 hover:text-red-300 text-sm underline transition-colors"
              >
                Reset Vault (Deletes All Data)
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
