import { useState } from "react";
import {
  Upload,
  Download,
  X,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import { encryptItem, decryptItem } from "../lib/crypto";
import { supabase } from "../lib/supabaseClient";

export default function ImportExport({
  session,
  vaultKey,
  vaultItems,
  onImportSuccess,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("export");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });
  const [importPreview, setImportPreview] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);

  // Export vault items to CSV
  const handleExport = async () => {
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      if (vaultItems.length === 0) {
        setStatus({ type: "error", message: "No passwords to export" });
        setLoading(false);
        return;
      }

      // Decrypt items on-demand for export
      const csvRows = [];
      csvRows.push("Title,Username,Password,URL,Category,Notes,Created At");

      for (const item of vaultItems) {
        let decryptedData;
        if (item.encrypted_data) {
          try {
            decryptedData = await decryptItem(item.encrypted_data, vaultKey);
          } catch (e) {
            console.error("Failed to decrypt item during export:", item.id, e);
            decryptedData = { title: item.title || "Untitled", password: "[DECRYPT_FAILED]" };
          }
        } else {
          // Fallback for legacy plaintext items
          decryptedData = item;
        }

        // Escape CSV fields
        const escapeField = (field) => {
          if (!field) return "";
          const str = String(field);
          if (str.includes(",") || str.includes('"') || str.includes("\n")) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        };

        csvRows.push(
          [
            escapeField(decryptedData.title || "Untitled"),
            escapeField(decryptedData.username),
            escapeField(decryptedData.password || "[DECRYPT_FAILED]"),
            escapeField(decryptedData.url || decryptedData.site_url),
            escapeField(decryptedData.category),
            escapeField(decryptedData.notes),
            escapeField(item.created_at),
          ].join(","),
        );
      }

      // Create and download file
      const csvContent = csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `securevault-export-${new Date().toISOString().split("T")[0]}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      setStatus({
        type: "success",
        message: `Exported ${csvRows.length - 1} passwords successfully!`,
      });
    } catch (err) {
      console.error("Export error:", err);
      setStatus({ type: "error", message: "Failed to export passwords" });
    } finally {
      setLoading(false);
    }
  };

  // Handle file selection for import
  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setSelectedFile(file);
    setStatus({ type: "", message: "" });

    try {
      const text = await file.text();
      const rows = parseCSV(text);

      if (rows.length <= 1) {
        setStatus({ type: "error", message: "CSV file is empty or invalid" });
        return;
      }

      // Parse header and data
      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const preview = rows.slice(1, 6).map((row) => {
        const obj = {};
        headers.forEach((header, i) => {
          obj[header] = row[i] || "";
        });
        return obj;
      });

      setImportPreview({ headers, data: preview, totalRows: rows.length - 1 });
    } catch (err) {
      console.error("File read error:", err);
      setStatus({ type: "error", message: "Failed to read CSV file" });
    }
  };

  // Parse CSV text into array
  const parseCSV = (text) => {
    const rows = [];
    let current = "";
    let inQuotes = false;
    let row = [];

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === "," && !inQuotes) {
        row.push(current.trim());
        current = "";
      } else if ((char === "\n" || char === "\r") && !inQuotes) {
        if (current || row.length > 0) {
          row.push(current.trim());
          rows.push(row);
        }
        row = [];
        current = "";
        if (char === "\r" && nextChar === "\n") i++;
      } else {
        current += char;
      }
    }

    if (current || row.length > 0) {
      row.push(current.trim());
      rows.push(row);
    }

    return rows.filter((r) => r.some((c) => c));
  };

  // Handle import
  const handleImport = async () => {
    if (!selectedFile || !importPreview) return;

    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const text = await selectedFile.text();
      const rows = parseCSV(text);
      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const dataRows = rows.slice(1);

      let imported = 0;
      let failed = 0;

      for (const row of dataRows) {
        const obj = {};
        headers.forEach((header, i) => {
          obj[header] = row[i] || "";
        });

        const title = obj.title || obj.name || "Imported";
        const password = obj.password || obj.pass;

        if (!password) {
          failed++;
          continue;
        }

        try {
          const dataObj = {
            title,
            username: obj.username || obj.email || "",
            password: password,
            url: obj.url || obj.site_url || obj.website || "",
            category: obj.category || "Imported",
            notes: obj.notes || ""
          };
          
          const encrypted = await encryptItem(dataObj, vaultKey);

          const { error } = await supabase.from("passwords").insert({
            user_id: session.user.id,
            encrypted_data: encrypted,
          });

          if (error) {
            console.error("Import error:", error);
            failed++;
          } else {
            imported++;
          }
        } catch (err) {
          console.error("Encryption error during import:", err);
          failed++;
        }
      }

      setStatus({
        type: "success",
        message: `Imported ${imported} passwords successfully! ${failed > 0 ? `(${failed} failed)` : ""}`,
      });

      setSelectedFile(null);
      setImportPreview(null);
      onImportSuccess();
    } catch (err) {
      console.error("Import error:", err);
      setStatus({ type: "error", message: "Failed to import passwords" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Toggle Buttons */}
      <div className="flex gap-2">
        <button
          onClick={() => {
            setActiveTab("import");
            setIsOpen(true);
          }}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-colors text-sm"
        >
          <Upload size={16} />
          Import
        </button>
        <button
          onClick={() => {
            setActiveTab("export");
            setIsOpen(true);
          }}
          className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-colors text-sm"
        >
          <Download size={16} />
          Export
        </button>
      </div>

      {/* Modal */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-lg">
            {/* Header */}
            <div className="flex justify-between items-center p-6 border-b border-gray-700">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <FileSpreadsheet size={24} className="text-purple-500" />
                {activeTab === "export"
                  ? "Export Passwords"
                  : "Import Passwords"}
              </h2>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setStatus({ type: "", message: "" });
                  setSelectedFile(null);
                  setImportPreview(null);
                }}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-700">
              <button
                onClick={() => setActiveTab("export")}
                className={`flex-1 py-3 font-semibold text-sm transition-colors ${
                  activeTab === "export"
                    ? "bg-purple-600 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Download size={14} className="inline mr-2" />
                Export
              </button>
              <button
                onClick={() => setActiveTab("import")}
                className={`flex-1 py-3 font-semibold text-sm transition-colors ${
                  activeTab === "import"
                    ? "bg-purple-600 text-white"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Upload size={14} className="inline mr-2" />
                Import
              </button>
            </div>

            {/* Content */}
            <div className="p-6">
              {activeTab === "export" ? (
                <div>
                  <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 mb-4">
                    <h3 className="text-white font-semibold mb-2">
                      Export Your Vault
                    </h3>
                    <p className="text-gray-400 text-sm mb-3">
                      All {vaultItems.length} passwords will be decrypted and
                      exported to a CSV file.
                      <span className="text-yellow-400 font-semibold">
                        {" "}
                        Keep this file secure!
                      </span>
                    </p>
                    <button
                      onClick={handleExport}
                      disabled={loading || vaultItems.length === 0}
                      className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Download size={18} />
                      {loading ? "Exporting..." : "Download CSV"}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 mb-4">
                    <h3 className="text-white font-semibold mb-2">
                      Import from CSV
                    </h3>
                    <p className="text-gray-400 text-sm mb-3">
                      Upload a CSV file with columns: Title, Username, Password,
                      URL, Category, Notes
                    </p>
                    <label className="block">
                      <input
                        type="file"
                        accept=".csv"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                      <span className="block w-full bg-gray-700 hover:bg-gray-600 text-white py-3 rounded-lg font-semibold text-center cursor-pointer transition-colors">
                        <Upload size={18} className="inline mr-2" />
                        {selectedFile ? selectedFile.name : "Choose CSV File"}
                      </span>
                    </label>
                  </div>

                  {/* Preview */}
                  {importPreview && (
                    <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 mb-4">
                      <h4 className="text-white font-semibold mb-2">Preview</h4>
                      <p className="text-gray-400 text-sm mb-2">
                        {importPreview.totalRows} passwords found
                      </p>
                      <div className="bg-gray-800 rounded p-3 max-h-40 overflow-y-auto">
                        {importPreview.data.slice(0, 3).map((row, i) => (
                          <div
                            key={i}
                            className="text-gray-300 text-xs py-1 border-b border-gray-700 last:border-0"
                          >
                            <strong>
                              {row.title || row.name || "Untitled"}
                            </strong>
                            {row.username && ` - ${row.username}`}
                          </div>
                        ))}
                      </div>
                      <button
                        onClick={handleImport}
                        disabled={loading}
                        className="w-full mt-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
                      >
                        <CheckCircle size={18} />
                        {loading
                          ? "Importing..."
                          : `Import ${importPreview.totalRows} Passwords`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Status Message */}
              {status.message && (
                <div
                  className={`flex items-start gap-2 p-3 rounded-lg ${
                    status.type === "success"
                      ? "bg-green-900/20 border border-green-700/50 text-green-300"
                      : "bg-red-900/20 border border-red-700/50 text-red-300"
                  }`}
                >
                  {status.type === "success" ? (
                    <CheckCircle size={18} className="flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
                  )}
                  <p className="text-sm">{status.message}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
