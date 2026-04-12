import { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";
import { decryptItem } from "../lib/crypto";
import {
  History,
  RotateCcw,
  Trash2,
  X,
  Eye,
  EyeOff,
  AlertTriangle,
  Clock,
} from "lucide-react";

export default function PasswordHistory({
  vaultKey,
  passwordId,
  isOpen,
  onClose,
}) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showPasswordId, setShowPasswordId] = useState(null);
  const [decryptedPasswords, setDecryptedPasswords] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  useEffect(() => {
    if (isOpen && passwordId) {
      fetchHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, passwordId]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("password_history")
        .select("*")
        .eq("password_id", passwordId)
        .order("changed_at", { ascending: false });

      if (error) throw error;
      setHistory(data || []);
      setDecryptedPasswords({});
    } catch (err) {
      console.error("Error fetching history:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDecrypt = async (id, encryptedPassword) => {
    if (decryptedPasswords[id]) {
      setShowPasswordId(showPasswordId === id ? null : id);
      return;
    }

    try {
      const decrypted = await decryptItem(encryptedPassword, vaultKey);
      setDecryptedPasswords((prev) => ({ ...prev, [id]: decrypted.password || "No password" }));
      setShowPasswordId(id);
    } catch (err) {
      console.error("Failed to decrypt:", err);
      setDecryptedPasswords((prev) => ({ ...prev, [id]: "Decryption Error" }));
    }
  };

  const handleRestore = async (historyItem) => {
    if (
      !confirm(
        "Restore this password? Current password will be added to history.",
      )
    ) {
      return;
    }

    try {
      // First, fetch the current password's encrypted_data to save in history
      const { data: currentItem, error: fetchError } = await supabase
        .from("passwords")
        .select("encrypted_data")
        .eq("id", passwordId)
        .single();

      if (fetchError) throw fetchError;

      // Save current encrypted_data to history before overwriting
      if (currentItem?.encrypted_data) {
        const { error: historyError } = await supabase
          .from("password_history")
          .insert({
            password_id: passwordId,
            encrypted_password: currentItem.encrypted_data,
            changed_at: new Date().toISOString(),
          });

        if (historyError) throw historyError;
      }

      // Now restore the old version
      const { error } = await supabase
        .from("passwords")
        .update({
          encrypted_data: historyItem.encrypted_password,
        })
        .eq("id", passwordId);

      if (error) throw error;

      alert("Password restored successfully!");
      onClose();
    } catch (err) {
      console.error("Error restoring password:", err);
      alert("Failed to restore password");
    }
  };

  const handleDeleteHistory = async (historyId) => {
    try {
      const { error } = await supabase
        .from("password_history")
        .delete()
        .eq("id", historyId);

      if (error) throw error;

      setDeleteConfirm(null);
      fetchHistory();
    } catch (err) {
      console.error("Error deleting history:", err);
      alert("Failed to delete history entry");
    }
  };

  const handleClearAllHistory = async () => {
    if (!confirm("Delete all password history for this item?")) return;

    try {
      const { error } = await supabase
        .from("password_history")
        .delete()
        .eq("password_id", passwordId);

      if (error) throw error;

      setHistory([]);
      setDecryptedPasswords({});
    } catch (err) {
      console.error("Error clearing history:", err);
      alert("Failed to clear history");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <History size={24} className="text-purple-500" />
            Password History
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="text-center py-8">
              <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-gray-400">Loading history...</p>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12">
              <Clock size={48} className="mx-auto text-gray-600 mb-4" />
              <p className="text-gray-400">No password history yet</p>
              <p className="text-gray-500 text-sm mt-2">
                History is saved when you update a password
              </p>
            </div>
          ) : (
            <>
              {/* Clear All */}
              <div className="flex justify-end mb-4">
                <button
                  onClick={handleClearAllHistory}
                  className="text-red-400 hover:text-red-300 text-sm flex items-center gap-1 transition-colors"
                >
                  <Trash2 size={14} />
                  Clear All
                </button>
              </div>

              {/* History List */}
              <div className="space-y-3">
                {history.map((item, index) => (
                  <div
                    key={item.id}
                    className="bg-gray-900 border border-gray-700 rounded-lg p-4"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2">
                        <span className="bg-purple-900/50 text-purple-300 text-xs px-2 py-1 rounded">
                          v{history.length - index}
                        </span>
                        <span className="text-gray-500 text-xs">
                          {new Date(item.changed_at).toLocaleString()}
                        </span>
                      </div>
                      {deleteConfirm === item.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-yellow-400 text-xs flex items-center gap-1">
                            <AlertTriangle size={12} />
                            Delete?
                          </span>
                          <button
                            onClick={() => handleDeleteHistory(item.id)}
                            className="text-red-400 hover:text-red-300 text-xs"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(null)}
                            className="text-gray-400 hover:text-white text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeleteConfirm(item.id)}
                          className="text-gray-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between bg-gray-800 rounded p-3">
                      <span className="font-mono text-gray-300 text-sm flex-1">
                        {showPasswordId === item.id
                          ? decryptedPasswords[item.id] || "Decrypting..."
                          : "••••••••••••"}
                      </span>
                      <div className="flex gap-1 ml-2">
                        <button
                          onClick={() =>
                            handleDecrypt(item.id, item.encrypted_password)
                          }
                          className="p-1 text-gray-400 hover:text-purple-500 transition-colors"
                          title={showPasswordId === item.id ? "Hide" : "Show"}
                        >
                          {showPasswordId === item.id ? (
                            <EyeOff size={16} />
                          ) : (
                            <Eye size={16} />
                          )}
                        </button>
                        <button
                          onClick={() => handleRestore(item)}
                          className="p-1 text-gray-400 hover:text-green-500 transition-colors"
                          title="Restore this version"
                        >
                          <RotateCcw size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
