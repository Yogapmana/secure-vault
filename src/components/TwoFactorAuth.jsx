import { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import QRCode from "qrcode";
import {
  Shield,
  Smartphone,
  Check,
  X,
  AlertCircle,
  CheckCircle,
  RefreshCw,
} from "lucide-react";

export default function TwoFactorAuth({ session }) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [setupStep, setSetupStep] = useState(0); // 0 = not setup, 1 = qr, 2 = verify
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [factorId, setFactorId] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    checkMFAStatus();
  }, [session]);

  const checkMFAStatus = async () => {
    try {
      const { data } = await supabase.auth.mfa.listFactors();
      const totpFactors = data?.totp || [];
      setMfaEnabled(totpFactors.length > 0);
    } catch (err) {
      console.error("Error checking MFA status:", err);
    }
  };

  const handleEnableMFA = async () => {
    setError("");
    setLoading(true);

    try {
      // Create TOTP factor
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
      });

      if (error) throw error;

      setFactorId(data.id);
      setSecret(data.totp.secret);

      // Generate QR code
      const qrCodeUrl = await QRCode.toDataURL(data.totp.uri, {
        width: 256,
        margin: 2,
      });
      setQrCode(qrCodeUrl);

      setSetupStep(1);
    } catch (err) {
      console.error("Error enabling MFA:", err);
      setError("Failed to setup 2FA. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndEnable = async () => {
    if (!verifyCode || verifyCode.length !== 6) {
      setError("Enter a valid 6-digit code");
      return;
    }

    setError("");
    setLoading(true);

    try {
      // Challenge the factor
      const { data: challengeData, error: challengeError } =
        await supabase.auth.mfa.challenge({
          factorId: factorId,
        });

      if (challengeError) throw challengeError;

      // Verify the challenge
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factorId,
        challengeId: challengeData.id,
        code: verifyCode,
      });

      if (verifyError) throw verifyError;

      setSuccess("2FA enabled successfully!");
      setMfaEnabled(true);
      setSetupStep(0);
      setVerifyCode("");

      setTimeout(() => {
        setSuccess("");
        setIsOpen(false);
      }, 2000);
    } catch (err) {
      console.error("Error verifying MFA:", err);
      setError("Invalid code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDisableMFA = async () => {
    setError("");
    
    // Show TOTP verification instead of simple confirm
    setSetupStep(2);
    setVerifyCode("");
  };

  const handleDisableWithVerification = async () => {
    if (!verifyCode || verifyCode.length !== 6) {
      setError("Enter a valid 6-digit code");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data } = await supabase.auth.mfa.listFactors();
      const totpFactors = data?.totp || [];

      if (totpFactors.length === 0) {
        setMfaEnabled(false);
        resetSetup();
        setIsOpen(false);
        return;
      }

      // First challenge the factor to get AAL2
      const { data: challengeData, error: challengeError } =
        await supabase.auth.mfa.challenge({
          factorId: totpFactors[0].id,
        });

      if (challengeError) throw challengeError;

      // Verify the challenge (this upgrades to AAL2)
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: totpFactors[0].id,
        challengeId: challengeData.id,
        code: verifyCode,
      });

      if (verifyError) throw verifyError;

      // Now we're AAL2, can unenroll
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({
        factorId: totpFactors[0].id,
      });

      if (unenrollError) throw unenrollError;

      setMfaEnabled(false);
      setSuccess("2FA disabled successfully");
      resetSetup();
      setTimeout(() => {
        setSuccess("");
        setIsOpen(false);
      }, 2000);
    } catch (err) {
      console.error("Error disabling MFA:", err);
      setError("Invalid code or failed to disable 2FA");
    } finally {
      setLoading(false);
    }
  };

  const resetSetup = () => {
    setSetupStep(0);
    setQrCode("");
    setSecret("");
    setFactorId("");
    setVerifyCode("");
    setError("");
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm transition-colors ${
          mfaEnabled
            ? "bg-green-600 hover:bg-green-700 text-white"
            : "bg-yellow-600 hover:bg-yellow-700 text-white"
        }`}
      >
        <Shield size={16} />
        {mfaEnabled ? "2FA Enabled" : "Enable 2FA"}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-md">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Shield size={24} className="text-purple-500" />
            Two-Factor Authentication
          </h2>
          <button
            onClick={() => {
              setIsOpen(false);
              resetSetup();
            }}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Success Message */}
          {success && (
            <div className="bg-green-900/20 border border-green-700/50 rounded-lg p-3 mb-4 flex items-center gap-2">
              <CheckCircle size={18} className="text-green-400 flex-shrink-0" />
              <p className="text-green-300 text-sm">{success}</p>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-3 mb-4 flex items-center gap-2">
              <AlertCircle size={18} className="text-red-400 flex-shrink-0" />
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}

          {/* Already Enabled - Show Disable Option */}
          {mfaEnabled && setupStep === 0 ? (
            <div className="text-center">
              <div className="bg-green-900/20 border border-green-700/50 rounded-lg p-4 mb-4">
                <CheckCircle
                  size={48}
                  className="mx-auto text-green-400 mb-2"
                />
                <h3 className="text-white font-semibold mb-1">
                  2FA is Enabled
                </h3>
                <p className="text-gray-400 text-sm">
                  Your account is protected with two-factor authentication
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setIsOpen(false)}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={handleDisableMFA}
                  disabled={loading}
                  className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <X size={18} />
                  Disable
                </button>
              </div>
            </div>
          ) : setupStep === 0 ? (
            // Initial Setup Screen
            <div className="text-center">
              <div className="bg-gray-900 border border-gray-700 rounded-lg p-6 mb-4">
                <Smartphone
                  size={48}
                  className="mx-auto text-purple-400 mb-3"
                />
                <h3 className="text-white font-semibold mb-2">
                  Enable Two-Factor Authentication
                </h3>
                <p className="text-gray-400 text-sm mb-4">
                  Add an extra layer of security to your account. You'll need an
                  authenticator app like Google Authenticator, Authy, or
                  Microsoft Authenticator.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsOpen(false)}
                    className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleEnableMFA}
                    disabled={loading}
                    className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    <Shield size={18} />
                    {loading ? "Setting up..." : "Enable 2FA"}
                  </button>
                </div>
              </div>
            </div>
          ) : setupStep === 1 ? (
            // QR Code Screen
            <div>
              <h3 className="text-white font-semibold mb-4 text-center">
                Step 1: Scan QR Code
              </h3>
              <div className="bg-white rounded-lg p-4 mb-4 flex justify-center">
                <img src={qrCode} alt="TOTP QR Code" className="w-64 h-64" />
              </div>
              <p className="text-gray-400 text-sm text-center mb-2">
                Scan this QR code with your authenticator app
              </p>
              <p className="text-gray-500 text-xs text-center break-all bg-gray-900 p-2 rounded mb-4">
                Secret: {secret}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={resetSetup}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setSetupStep(2)}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg font-semibold transition-colors"
                >
                  Next: Verify
                </button>
              </div>
            </div>
          ) : (
            // Verify Code Screen
            <div>
              <h3 className="text-white font-semibold mb-4 text-center">
                {mfaEnabled ? "Verify to Disable 2FA" : "Step 2: Verify Code"}
              </h3>
              <div className="mb-4">
                <label className="block text-gray-300 text-sm mb-2">
                  Enter the 6-digit code from your authenticator app:
                </label>
                <input
                  type="text"
                  value={verifyCode}
                  onChange={(e) =>
                    setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  maxLength={6}
                  className="w-full bg-gray-900 border border-gray-600 text-white text-center text-2xl tracking-widest py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => mfaEnabled ? resetSetup() : setSetupStep(1)}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors"
                >
                  {mfaEnabled ? "Cancel" : "Back"}
                </button>
                <button
                  onClick={mfaEnabled ? handleDisableWithVerification : handleVerifyAndEnable}
                  disabled={loading || verifyCode.length !== 6}
                  className={`flex-1 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 ${
                    mfaEnabled
                      ? "bg-red-600 hover:bg-red-700 disabled:bg-gray-600"
                      : "bg-green-600 hover:bg-green-700 disabled:bg-gray-600"
                  }`}
                >
                  <Check size={18} />
                  {loading ? "Processing..." : mfaEnabled ? "Verify & Disable" : "Enable 2FA"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
