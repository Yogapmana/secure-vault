import { useState } from "react";
import { Copy, RefreshCw, X, Check } from "lucide-react";

export default function PasswordGenerator({ onUsePassword, onClose }) {
  const [length, setLength] = useState(16);
  const [includeUppercase, setIncludeUppercase] = useState(true);
  const [includeLowercase, setIncludeLowercase] = useState(true);
  const [includeNumbers, setIncludeNumbers] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(true);
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [copied, setCopied] = useState(false);
  const [strength, setStrength] = useState(0);

  const generatePassword = () => {
    let charset = "";
    if (includeUppercase) charset += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (includeLowercase) charset += "abcdefghijklmnopqrstuvwxyz";
    if (includeNumbers) charset += "0123456789";
    if (includeSymbols) charset += "!@#$%^&*()_+-=[]{}|;:,.<>?";

    if (charset.length === 0) {
      alert("Please select at least one character type");
      return;
    }

    let password = "";
    const array = new Uint32Array(length);
    crypto.getRandomValues(array);

    for (let i = 0; i < length; i++) {
      password += charset[array[i] % charset.length];
    }

    setGeneratedPassword(password);
    calculateStrength(password);
  };

  const calculateStrength = (password) => {
    let score = 0;
    if (password.length >= 12) score += 1;
    if (password.length >= 16) score += 1;
    if (/[a-z]/.test(password)) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^a-zA-Z0-9]/.test(password)) score += 1;
    setStrength(Math.min(score, 5));
  };

  const copyToClipboard = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  const handleUsePassword = () => {
    if (generatedPassword) {
      onUsePassword(generatedPassword);
    }
  };

  const strengthLabels = ["", "Very Weak", "Weak", "Fair", "Strong", "Very Strong"];
  const strengthColors = ["", "red", "orange", "yellow", "lime", "green"];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-lg">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-700">
          <h2 className="text-2xl font-bold text-white">Password Generator</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Generated Password Display */}
        <div className="p-6">
          <div className="bg-gray-900 border border-gray-600 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-400 text-sm">Generated Password:</span>
              <div className="flex gap-2">
                <button
                  onClick={copyToClipboard}
                  disabled={!generatedPassword}
                  className="text-gray-400 hover:text-green-500 disabled:opacity-50 transition-colors"
                  title="Copy"
                >
                  {copied ? <Check size={18} className="text-green-500" /> : <Copy size={18} />}
                </button>
                <button
                  onClick={generatePassword}
                  className="text-gray-400 hover:text-purple-500 transition-colors"
                  title="Regenerate"
                >
                  <RefreshCw size={18} />
                </button>
              </div>
            </div>
            <p className="font-mono text-white text-lg break-all min-h-[3rem]">
              {generatedPassword || "Click generate to create a password"}
            </p>
          </div>

          {/* Strength Indicator */}
          {generatedPassword && (
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-400 text-sm">Strength:</span>
                <span
                  className={`text-${strengthColors[strength]}-400 font-semibold text-sm`}
                >
                  {strengthLabels[strength]}
                </span>
              </div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`h-2 flex-1 rounded ${
                      i <= strength
                        ? `bg-${strengthColors[strength]}-500`
                        : "bg-gray-700"
                    }`}
                    style={{
                      backgroundColor:
                        i <= strength ? strengthColors[strength] : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Length Slider */}
          <div className="mb-6">
            <div className="flex justify-between mb-2">
              <label className="text-gray-300 font-medium">Password Length</label>
              <span className="text-purple-400 font-bold">{length}</span>
            </div>
            <input
              type="range"
              min="8"
              max="32"
              value={length}
              onChange={(e) => setLength(parseInt(e.target.value))}
              className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-gray-500 text-xs mt-1">
              <span>8</span>
              <span>32</span>
            </div>
          </div>

          {/* Options */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeUppercase}
                onChange={(e) => setIncludeUppercase(e.target.checked)}
                className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-purple-600 focus:ring-purple-500"
              />
              <span className="text-gray-300">A-Z</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLowercase}
                onChange={(e) => setIncludeLowercase(e.target.checked)}
                className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-purple-600 focus:ring-purple-500"
              />
              <span className="text-gray-300">a-z</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeNumbers}
                onChange={(e) => setIncludeNumbers(e.target.checked)}
                className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-purple-600 focus:ring-purple-500"
              />
              <span className="text-gray-300">0-9</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSymbols}
                onChange={(e) => setIncludeSymbols(e.target.checked)}
                className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-purple-600 focus:ring-purple-500"
              />
              <span className="text-gray-300">!@#%</span>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={generatePassword}
              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw size={18} />
              Generate
            </button>
            <button
              onClick={handleUsePassword}
              disabled={!generatedPassword}
              className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white py-3 rounded-lg font-semibold transition-colors"
            >
              Use Password
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
