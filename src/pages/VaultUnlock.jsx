import { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { Lock, Eye, EyeOff, Shield } from "lucide-react";

export default function VaultUnlock({ session, onUnlock }) {
  const [masterPassword, setMasterPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasMasterPassword, setHasMasterPassword] = useState(null); // null = checking

  // Check if user has a master password hash stored
  useEffect(() => {
    const checkMasterPasswordSetup = async () => {
      const { data, error } = await supabase
        .from("user_profiles")
        .select("master_password_hash")
        .eq("user_id", session.user.id)
        .single();

      if (error) {
        console.error("Error checking master password:", error);
        setError("Failed to verify vault setup. Please try again.");
        setHasMasterPassword(false);
      } else {
        setHasMasterPassword(!!data?.master_password_hash);
      }
    };

    checkMasterPasswordSetup();
  }, [session.user.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // Create hash from entered password
      const hashBuffer = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(masterPassword)
      );
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const enteredPasswordHash = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");

      // Fetch stored hash from database
      const { data, error } = await supabase
        .from("user_profiles")
        .select("master_password_hash")
        .eq("user_id", session.user.id)
        .single();

      if (error) {
        throw new Error("Failed to retrieve vault data");
      }

      // Compare hashes
      if (enteredPasswordHash === data.master_password_hash) {
        onUnlock(masterPassword);
      } else {
        setError("Incorrect master password. Please try again.");
      }
    } catch (err) {
      console.error("Vault unlock error:", err);
      setError("Failed to unlock vault. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (hasMasterPassword === null) {
    return (
      <div className="min-h-screen bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400">Loading vault...</p>
        </div>
      </div>
    );
  }

  if (hasMasterPassword === false) {
    return (
      <div className="min-h-screen bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
        <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl p-8 w-full max-w-md text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-red-600 rounded-full mb-4">
            <Shield size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Vault Error</h1>
          <p className="text-gray-400 mb-6">
            Master password not configured for this account.
          </p>
          <p className="text-gray-500 text-sm">
            Please contact support or create a new account.
          </p>
        </div>
      </div>
    );
  }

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
        </form>

        {/* Footer */}
        <p className="text-center text-gray-500 text-xs mt-6">
          🔒 Zero-knowledge encryption. Your data stays private.
        </p>
      </div>
    </div>
  );
}
