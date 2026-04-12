import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "../lib/supabaseClient";
import { encryptItem, decryptItem } from "../lib/crypto";
import {
  Plus,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Edit2,
  X,
  Check,
  Key,
  Search,
  Folder,
  Sparkles,
  History,
} from "lucide-react";
import PasswordGenerator from "../components/PasswordGenerator";
import CategoriesManager from "../components/CategoriesManager";
import ImportExport from "../components/ImportExport";
import PasswordHistory from "../components/PasswordHistory";
import TwoFactorAuth from "../components/TwoFactorAuth";

/**
 * Validate a URL string. Only http: and https: protocols are allowed.
 */
function isValidUrl(urlString) {
  try {
    const url = new URL(urlString);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default function Dashboard({ session, masterKeyMaterial, onLock }) {
  // Store only encrypted data — never plaintext passwords in React state
  const [vaultItems, setVaultItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  // On-demand decrypted fields: { [itemId]: { password, username, ... } }
  const [decryptedCache, setDecryptedCache] = useState({});

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    title: "",
    username: "",
    password: "",
    url: "",
    category: "General",
    notes: "",
  });

  // UI state
  const [showPasswordId, setShowPasswordId] = useState(null);
  const [showGenerator, setShowGenerator] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historyItemId, setHistoryItemId] = useState(null);

  // Keep masterKeyMaterial in a ref so fetchData never goes stale
  const vaultKeyRef = useRef(masterKeyMaterial);
  useEffect(() => {
    vaultKeyRef.current = masterKeyMaterial;
  }, [masterKeyMaterial]);

  // Fetch passwords and categories — decrypts metadata (title, category, etc)
  // but NOT passwords. Passwords stay encrypted until user reveals them.
  const fetchData = useCallback(async () => {
    const { data: passwords, error: passError } = await supabase
      .from("passwords")
      .select("*")
      .order("updated_at", { ascending: false });

    const { data: cats, error: catError } = await supabase
      .from("categories")
      .select("*")
      .order("created_at", { ascending: true });

    if (passError) {
      console.error(passError);
    } else {
      const key = vaultKeyRef.current;
      const itemsWithMetadata = await Promise.all(
        (passwords || []).map(async (item) => {
          if (item.encrypted_data && key) {
            try {
              const decrypted = await decryptItem(item.encrypted_data, key);
              return {
                ...item,
                title: decrypted.title || "Untitled",
                category: decrypted.category || "General",
                username: decrypted.username || "",
                site_url: decrypted.url || "",
                notes: decrypted.notes || "",
                password: "", // Keep encrypted — decrypt on-demand only
                _encrypted: true,
              };
            } catch (e) {
              console.error("Failed to decrypt metadata for item", item.id, e);
              return { ...item, title: "Decryption Error", category: "Error" };
            }
          }
          return item;
        })
      );
      setVaultItems(itemsWithMetadata);
      setDecryptedCache({});
    }

    if (catError) {
      console.error(catError);
    } else {
      setCategories(cats || []);
    }
  }, []);

  // Decrypt the password field of a single item on demand
  const decryptItemOnDemand = useCallback(async (item) => {
    if (!item._encrypted || !item.encrypted_data) return item;

    const key = vaultKeyRef.current;
    if (!key) return item;

    try {
      const decrypted = await decryptItem(item.encrypted_data, key);
      return {
        ...item,
        password: decrypted.password || "",
      };
    } catch (e) {
      console.error("Failed to decrypt password for item", item.id, e);
      return { ...item, password: "[Decryption Error]" };
    }
  }, []);

  // Toggle password visibility — decrypts on first reveal
  const handleTogglePassword = useCallback(async (item) => {
    const isVisible = showPasswordId === item.id;

    if (isVisible) {
      setShowPasswordId(null);
      return;
    }

    setShowPasswordId(item.id);

    // If already decrypted in cache, skip
    if (decryptedCache[item.id]) return;

    const decrypted = await decryptItemOnDemand(item);
    setDecryptedCache((prev) => ({ ...prev, [item.id]: decrypted }));
  }, [showPasswordId, decryptedCache, decryptItemOnDemand]);

  // Get display data for an item — uses cached password if available
  const getDisplayItem = useCallback((item) => {
    const cached = decryptedCache[item.id];
    if (cached) return cached;
    return item; // Already has title, category, username from fetchData
  }, [decryptedCache]);

  // Auto-lock feature
  useEffect(() => {
    if (!onLock) return;
    
    let inactivityTimer;
    
    const resetTimer = () => {
      clearTimeout(inactivityTimer);
      // Lock vault after 15 minutes of inactivity
      inactivityTimer = setTimeout(() => {
        onLock();
      }, 15 * 60 * 1000); 
    };

    // Events that reset the timer
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    
    // Attach event listeners
    events.forEach(event => {
      document.addEventListener(event, resetTimer);
    });
    
    // Initialize timer
    resetTimer();

    // Cleanup
    return () => {
      clearTimeout(inactivityTimer);
      events.forEach(event => {
        document.removeEventListener(event, resetTimer);
      });
    };
  }, [onLock]);

  useEffect(() => {
    fetchData();

    // Realtime subscription for cloud sync
    const subscription = supabase
      .channel("passwords-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "passwords",
          filter: `user_id=eq.${session.user.id}`,
        },
        () => {
          fetchData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Filter items based on search and category
  const filteredItems = vaultItems.filter((item) => {
    const display = getDisplayItem(item);
    const matchesSearch =
      display.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (display.username &&
        display.username.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (display.site_url &&
        display.site_url.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCategory =
      selectedCategory === "All" || display.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const dataObj = {
        title: formData.title,
        username: formData.username,
        password: formData.password,
        url: formData.url,
        category: formData.category,
        notes: formData.notes,
      };
      
      const cipherString = await encryptItem(dataObj, masterKeyMaterial);

      if (editingId) {
        // Get current password and save to history before updating
        const currentItem = vaultItems.find((item) => item.id === editingId);
        if (currentItem) {
          // Store old cipher string in history
          await supabase.from("password_history").insert({
            password_id: editingId,
            encrypted_password: currentItem.encrypted_data || currentItem.encrypted_password,
            changed_at: new Date().toISOString(),
          });
        }

        // Update existing
        const { error } = await supabase
          .from("passwords")
          .update({
            encrypted_data: cipherString,
            encrypted_password: "migrated" // Keep old columns satisfied
          })
          .eq("id", editingId);

        if (error) throw error;
        setEditingId(null);
      } else {
        // Insert new
        const { error } = await supabase.from("passwords").insert({
          user_id: session.user.id,
          encrypted_data: cipherString,
          encrypted_password: "migrated", // Dummy value to bypass any NOT NULL constraints on old schema
        });

        if (error) throw error;
      }

      resetForm();
      fetchData();
    } catch {
      alert("Failed to save password");
    } finally {
      setLoading(false);
    }
  };

  // Edit item — decrypts if not already cached
  const handleEdit = async (item) => {
    const display = decryptedCache[item.id] || await decryptItemOnDemand(item);
    if (!decryptedCache[item.id]) {
      setDecryptedCache((prev) => ({ ...prev, [item.id]: display }));
    }
    setFormData({
      title: display.title,
      username: display.username || "",
      password: display.password || "",
      url: display.site_url || "",
      category: display.category || "General",
      notes: display.notes || "",
    });
    setEditingId(item.id);
    setShowForm(true);
  };

  // Delete item
  const handleDelete = async (id) => {
    if (!confirm("Are you sure you want to delete this item?")) return;

    const { error } = await supabase.from("passwords").delete().eq("id", id);

    if (error) {
      console.error("Error deleting:", error);
      alert("Failed to delete item");
    } else {
      fetchData();
    }
  };

  // Copy to clipboard
  const handleCopy = async (text, fieldName) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      title: "",
      username: "",
      password: "",
      url: "",
      category: "General",
      notes: "",
    });
    setEditingId(null);
    setShowForm(false);
  };

  // Use generated password
  const handleUseGeneratedPassword = (password) => {
    setFormData((prev) => ({ ...prev, password }));
    setShowGenerator(false);
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Key className="text-purple-500" /> My Secure Vault
        </h1>
        <div className="flex flex-wrap gap-2">
          <TwoFactorAuth session={session} />
          <ImportExport
            session={session}
            vaultKey={masterKeyMaterial}
            vaultItems={vaultItems}
            onImportSuccess={fetchData}
          />
          <CategoriesManager
            session={session}
            categories={categories}
            onCategoriesChange={fetchData}
          />
          <button
            onClick={() => setShowGenerator(!showGenerator)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-colors text-sm"
          >
            <Sparkles size={16} />
            Generate
          </button>
          <button
            onClick={() => {
              resetForm();
              setShowForm(!showForm);
            }}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-colors text-sm"
          >
            <Plus size={16} />
            Add New
          </button>
        </div>
      </div>

      {/* Password Generator Modal */}
      {showGenerator && (
        <PasswordGenerator
          onUsePassword={handleUseGeneratedPassword}
          onClose={() => setShowGenerator(false)}
        />
      )}

      {/* Search and Filter Bar */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 mb-6">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={20}
            />
            <input
              type="text"
              placeholder="Search passwords..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-gray-900 border border-gray-600 text-white pl-10 pr-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <Folder size={18} className="text-gray-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-gray-900 border border-gray-600 text-white px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-gray-800 border border-gray-700 rounded-xl p-6 mb-6"
        >
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-white">
              {editingId ? "Edit Password" : "Add New Password"}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="text-gray-400 hover:text-white transition-colors"
            >
              <X size={24} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <input
              type="text"
              placeholder="Title (e.g., Gmail)"
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              className="bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
              required
            />
            <input
              type="text"
              placeholder="Username / Email"
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
              className="bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <div className="relative">
              <input
                type="password"
                placeholder="Password"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                className="bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 w-full"
                required
              />
              <button
                type="button"
                onClick={() => setShowGenerator(true)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-purple-500 transition-colors"
                title="Generate Password"
              >
                <Sparkles size={18} />
              </button>
            </div>
            <input
              type="url"
              placeholder="URL (e.g., https://gmail.com)"
              value={formData.url}
              onChange={(e) =>
                setFormData({ ...formData, url: e.target.value })
              }
              className="bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <select
              value={formData.category}
              onChange={(e) =>
                setFormData({ ...formData, category: e.target.value })
              }
              className="bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              {categories.length === 0 ? (
                <option value="General">General</option>
              ) : (
                categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <textarea
            placeholder="Notes (optional)"
            value={formData.notes}
            onChange={(e) =>
              setFormData({ ...formData, notes: e.target.value })
            }
            className="w-full bg-gray-900 border border-gray-600 text-white px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 mb-4"
            rows="3"
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={resetForm}
              className="bg-gray-700 hover:bg-gray-600 text-white px-6 py-3 rounded-lg font-semibold flex items-center gap-2 transition-colors"
            >
              <X size={18} />
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-6 py-3 rounded-lg font-semibold flex items-center gap-2 transition-colors"
            >
              <Check size={18} />
              {loading ? "Saving..." : editingId ? "Update" : "Save"}
            </button>
          </div>
        </form>
      )}

      {/* Vault Items List */}
      <div className="space-y-4">
        {filteredItems.length === 0 ? (
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-12 text-center">
            <Key size={48} className="mx-auto text-gray-600 mb-4" />
            <p className="text-gray-400 text-lg">
              {searchQuery
                ? "No passwords match your search"
                : "No passwords saved yet. Add your first password!"}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const display = getDisplayItem(item);
            return (
            <VaultItem
              key={item.id}
              item={display}
              showPassword={showPasswordId === item.id}
              onTogglePassword={() => handleTogglePassword(item)}
              onCopy={handleCopy}
              copiedField={copiedField}
              onEdit={() => handleEdit(item)}
              onDelete={() => handleDelete(item.id)}
              onViewHistory={() => {
                setHistoryItemId(item.id);
                setShowHistory(true);
              }}
            />
            );
          })
        )}
      </div>

      {/* Password History Modal */}
      {showHistory && (
        <PasswordHistory
          vaultKey={masterKeyMaterial}
          passwordId={historyItemId}
          isOpen={showHistory}
          onClose={() => {
            setShowHistory(false);
            setHistoryItemId(null);
          }}
        />
      )}
    </div>
  );
}

// Vault Item Component
function VaultItem({
  item,
  showPassword,
  onTogglePassword,
  onCopy,
  copiedField,
  onEdit,
  onDelete,
  onViewHistory,
}) {
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 hover:border-gray-600 transition-colors">
      <div className="flex justify-between items-start mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-lg font-semibold text-white">{item.title}</h3>
            <span className="bg-purple-900/50 text-purple-300 text-xs px-2 py-1 rounded">
              {item.category || "General"}
            </span>
          </div>
          {item.username && (
            <div className="flex items-center gap-2 mb-1">
              <span className="text-gray-400 text-sm">Username:</span>
              <span className="text-gray-200 text-sm">{item.username}</span>
              <button
                onClick={() => onCopy(item.username, `user-${item.id}`)}
                className="text-gray-400 hover:text-purple-500 transition-colors"
                title="Copy username"
              >
                <Copy size={14} />
              </button>
              {copiedField === `user-${item.id}` && (
                <span className="text-green-400 text-xs">Copied!</span>
              )}
            </div>
          )}
          {item.site_url && isValidUrl(item.site_url) && (
            <p className="text-gray-400 text-sm mb-1">
              URL:{" "}
              <a
                href={item.site_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-purple-400 hover:underline"
              >
                {item.site_url}
              </a>
            </p>
          )}
        </div>
        <div className="flex gap-1">
          <button
            onClick={onViewHistory}
            className="p-2 text-gray-400 hover:text-purple-500 hover:bg-gray-700 rounded-lg transition-colors"
            title="View History"
          >
            <History size={18} />
          </button>
          <button
            onClick={onEdit}
            className="p-2 text-gray-400 hover:text-blue-500 hover:bg-gray-700 rounded-lg transition-colors"
            title="Edit"
          >
            <Edit2 size={18} />
          </button>
          <button
            onClick={onDelete}
            className="p-2 text-gray-400 hover:text-red-500 hover:bg-gray-700 rounded-lg transition-colors"
            title="Delete"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between bg-gray-900 rounded-lg p-3">
        <div className="flex-1">
          <span className="text-gray-400 text-sm mr-2">Password:</span>
          <span className="font-mono text-gray-200">
            {showPassword ? item.password : "••••••••••••"}
          </span>
        </div>
        <div className="flex gap-1">
          <button
            onClick={onTogglePassword}
            className="p-2 text-gray-400 hover:text-purple-500 hover:bg-gray-700 rounded-lg transition-colors"
            title={showPassword ? "Hide" : "Show"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
          {showPassword && (
            <button
              onClick={() => onCopy(item.password, `pass-${item.id}`)}
              className="p-2 text-gray-400 hover:text-green-500 hover:bg-gray-700 rounded-lg transition-colors"
              title="Copy password"
            >
              <Copy size={18} />
            </button>
          )}
          {copiedField === `pass-${item.id}` && (
            <span className="text-green-400 text-xs ml-2">Copied!</span>
          )}
        </div>
      </div>

      {item.notes && (
        <p className="text-gray-500 text-sm mt-3 italic">Note: {item.notes}</p>
      )}

      <p className="text-gray-600 text-xs mt-2">
        Updated: {new Date(item.updated_at).toLocaleString()}
      </p>
    </div>
  );
}
