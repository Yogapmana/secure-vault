import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import {
  Lock,
  Mail,
  UserPlus,
  LogIn,
  AlertCircle,
  Shield,
  Smartphone,
  Check,
} from "lucide-react";

export default function Auth() {
  const [loading, setLoading] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [masterPassword, setMasterPassword] = useState("");
  const [confirmMasterPassword, setConfirmMasterPassword] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [step, setStep] = useState(1); // 1 = auth, 2 = master password (registration only)

  // MFA states
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState("");
  const [mfaChallengeId, setMfaChallengeId] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaLoading, setMfaLoading] = useState(false);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    // Validation for registration
    if (isRegister && step === 1) {
      if (password.length < 8) {
        setError("Password must be at least 8 characters long");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match");
        return;
      }
      // Move to master password step
      setStep(2);
      return;
    }

    setLoading(true);

    try {
      if (isRegister && step === 2) {
        // Validate master password
        if (masterPassword.length < 8) {
          setError("Master Password must be at least 8 characters long");
          setLoading(false);
          return;
        }
        if (masterPassword !== confirmMasterPassword) {
          setError("Master Passwords do not match");
          setLoading(false);
          return;
        }

        // Create Supabase account
        const { data: authData, error: authError } = await supabase.auth.signUp(
          {
            email,
            password,
            options: {
              emailRedirectTo: window.location.origin,
            },
          },
        );
        if (authError) throw authError;

        // If account created successfully, store master password hash
        if (authData.user) {
          // Create verification hash from master password
          const hashBuffer = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(masterPassword),
          );
          const hashArray = Array.from(new Uint8Array(hashBuffer));
          const masterPasswordHash = hashArray
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");

          // Store the hash in user_profiles table
          const { error: profileError } = await supabase
            .from("user_profiles")
            .insert({
              user_id: authData.user.id,
              master_password_hash: masterPasswordHash,
            });

          if (profileError) {
            console.error(
              "Failed to store master password hash:",
              profileError,
            );
            // Note: Account is created but profile failed
          }
        }

        setSuccessMessage(
          "Registration successful! Check your email to confirm your account.",
        );
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        setMasterPassword("");
        setConfirmMasterPassword("");
        setStep(1);
      } else {
        // LOGIN FLOW
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;

        // Check if user has MFA factors enrolled
        const { data: factorsData, error: factorsError } =
          await supabase.auth.mfa.listFactors();

        if (!factorsError && factorsData?.totp && factorsData.totp.length > 0) {
          // MFA is enabled - need to verify TOTP
          setMfaRequired(true);
          setMfaFactorId(factorsData.totp[0].id);

          // Challenge the factor
          const { data: challengeData, error: challengeError } =
            await supabase.auth.mfa.challenge({
              factorId: factorsData.totp[0].id,
            });

          if (challengeError) throw challengeError;
          setMfaChallengeId(challengeData.id);
        }
        // If no MFA factors, proceed directly to vault unlock
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBackToAuth = () => {
    setStep(1);
    setError("");
    setMasterPassword("");
    setConfirmMasterPassword("");
  };

  const handleTotpVerify = async () => {
    if (!totpCode || totpCode.length !== 6) {
      setError("Enter a valid 6-digit code");
      return;
    }

    setMfaLoading(true);
    setError("");

    try {
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: mfaChallengeId,
        code: totpCode,
      });

      if (verifyError) throw verifyError;

      // MFA verified - proceed to vault unlock
      setMfaRequired(false);
    } catch (err) {
      console.error("MFA verification error:", err);
      setError("Invalid TOTP code. Please try again.");

      // Re-challenge for next attempt
      try {
        const { data: challengeData } = await supabase.auth.mfa.challenge({
          factorId: mfaFactorId,
        });
        if (challengeData) setMfaChallengeId(challengeData.id);
      } catch (rechallengeErr) {
        console.error("Re-challenge failed:", rechallengeErr);
      }
    } finally {
      setMfaLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-gray-900 via-purple-900 to-gray-900 p-4">
      <div className="max-w-md w-full bg-gray-800 rounded-2xl shadow-2xl p-8 border border-gray-700">
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="bg-purple-600 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
            {mfaRequired ? (
              <Smartphone className="text-white" size={40} />
            ) : (
              <Lock className="text-white" size={40} />
            )}
          </div>
          <h2 className="text-3xl font-bold text-white">SecureVault</h2>
          <p className="text-gray-400 mt-2">
            {mfaRequired
              ? "Enter your authentication code"
              : isRegister
                ? "Create your secure vault"
                : "Unlock your passwords"}
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-4 mb-4 flex items-start gap-3">
            <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
            <p className="text-red-300 text-sm">{error}</p>
          </div>
        )}

        {/* Success Message */}
        {successMessage && (
          <div className="bg-green-900/20 border border-green-700/50 rounded-lg p-4 mb-4">
            <p className="text-green-300 text-sm">{successMessage}</p>
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {isRegister && step === 2 ? (
            // Master Password Step
            <>
              <div className="bg-blue-900/20 border border-blue-700/50 rounded-lg p-3 mb-4">
                <div className="flex items-start gap-2">
                  <Shield size={18} className="text-blue-400 mt-0.5 shrink-0" />
                  <p className="text-blue-300 text-xs text-left">
                    <strong>Step 2/2:</strong> Set your Master Password. This is
                    the ONLY key to unlock your vault. It cannot be recovered if
                    forgotten!
                  </p>
                </div>
              </div>

              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  size={20}
                />
                <input
                  type="password"
                  placeholder="Master Password (min 8 characters)"
                  className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  value={masterPassword}
                  onChange={(e) => setMasterPassword(e.target.value)}
                  required
                />
              </div>

              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  size={20}
                />
                <input
                  type="password"
                  placeholder="Confirm Master Password"
                  className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  value={confirmMasterPassword}
                  onChange={(e) => setConfirmMasterPassword(e.target.value)}
                  required
                />
              </div>

              <div className="bg-yellow-900/20 border border-yellow-700/50 rounded-lg p-3">
                <p className="text-yellow-200 text-xs">
                  <strong>⚠️ Critical:</strong> If you forget this password, you
                  will LOSE ALL your saved passwords forever. There is NO
                  recovery option!
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToAuth}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-semibold py-3 rounded-lg transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Shield size={18} /> Create Vault
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            // Auth Step (Email/Password)
            <>
              <div className="relative">
                <Mail
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  size={20}
                />
                <input
                  type="email"
                  placeholder="Email address"
                  className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="relative">
                <Lock
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                  size={20}
                />
                <input
                  type="password"
                  placeholder="Password"
                  className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {isRegister && (
                <div className="relative">
                  <Lock
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                    size={20}
                  />
                  <input
                    type="password"
                    placeholder="Confirm password"
                    className="w-full bg-gray-700 border border-gray-600 text-white rounded-lg py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              )}

              {isRegister && (
                <div className="bg-blue-900/20 border border-blue-700/50 rounded-lg p-3">
                  <p className="text-blue-300 text-xs">
                    <strong>Step 1/2:</strong> Create your account. Next, you'll
                    set your Master Password.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Processing...
                  </>
                ) : isRegister ? (
                  <>
                    <UserPlus size={18} /> Next: Set Master Password
                  </>
                ) : (
                  <>
                    <LogIn size={18} /> Login
                  </>
                )}
              </button>
            </>
          )}
        </form>

        {/* MFA Verification Screen */}
        {mfaRequired && (
          <div className="space-y-4">
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-6">
              <div className="text-center mb-4">
                <Smartphone
                  size={32}
                  className="mx-auto text-purple-400 mb-2"
                />
                <p className="text-gray-400 text-sm">
                  Open your authenticator app and enter the 6-digit code
                </p>
              </div>
              <input
                type="text"
                value={totpCode}
                onChange={(e) =>
                  setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                maxLength={6}
                className="w-full bg-gray-800 border border-gray-600 text-white text-center text-3xl tracking-widest py-4 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 mb-4"
              />
              <button
                onClick={handleTotpVerify}
                disabled={mfaLoading || totpCode.length !== 6}
                className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Check size={18} />
                {mfaLoading ? "Verifying..." : "Verify & Unlock"}
              </button>
            </div>
          </div>
        )}

        {/* Toggle Auth Mode */}
        {!mfaRequired && (
          <div className="mt-6 text-center">
            <button
              onClick={() => {
                setIsRegister(!isRegister);
                setError("");
                setSuccessMessage("");
                setConfirmPassword("");
                setMasterPassword("");
                setConfirmMasterPassword("");
                setStep(1);
              }}
              className="text-purple-400 hover:text-purple-300 text-sm font-medium transition-colors"
            >
              {isRegister
                ? "Already have an account? Login"
                : "Don't have an account? Register"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
