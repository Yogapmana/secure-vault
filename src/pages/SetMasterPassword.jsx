import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import {
  generateVerificationSalt,
  hashMasterPasswordForVerification,
} from "../lib/crypto";
import { Lock, Eye, EyeOff, Shield, CheckCircle, LogOut } from "lucide-react";

export default function SetMasterPassword({ session, onComplete }) {
  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleBackToLogin = async () => {
    await supabase.auth.signOut();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (masterPassword.length < 8) {
      setError("Master Password must be at least 8 characters long");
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

      // Store both the hash and its salt in user_profiles
      const { error } = await supabase.from("user_profiles").insert({
        user_id: session.user.id,
        master_password_hash: masterPasswordHash,
        master_password_salt: saltBase64,
      });

      if (error) {
        throw error;
      }

      onComplete(masterPassword);
    } catch (err) {
      setError(
        `Failed to set master password: ${err.message || "Unknown error"}`,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-purple-900 to-gray-900 flex items-center justify-center p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl p-8 w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-green-600 rounded-full mb-4">
            <CheckCircle size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">
            Account Created!
          </h1>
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
                placeholder="At least 8 characters"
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
            <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-3">
              <p className="text-red-300 text-sm">{error}</p>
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

        {/* Footer */}
        <p className="text-center text-gray-500 text-xs mt-6">
          🔒 Zero-knowledge encryption. Your data stays private.
        </p>
      </div>
    </div>
  );
}
