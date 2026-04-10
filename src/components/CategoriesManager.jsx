import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import {
  Folder,
  Plus,
  Edit2,
  Trash2,
  X,
  Check,
  FolderOpen,
  AlertTriangle,
} from "lucide-react";

export default function CategoriesManager({
  session,
  categories,
  onCategoriesChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryIcon, setCategoryIcon] = useState("folder");
  const [loading, setLoading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const defaultCategories = [
    "General",
    "Social Media",
    "Work",
    "Finance",
    "Shopping",
    "Entertainment",
    "Other",
  ];

  const handleCreateDefaults = async () => {
    setLoading(true);
    try {
      const inserts = defaultCategories.map((name) => ({
        user_id: session.user.id,
        name,
        icon: "folder",
      }));

      const { error } = await supabase.from("categories").insert(inserts);

      if (error) console.error("Error creating defaults:", error);
      onCategoriesChange();
    } catch (err) {
      console.error("Error creating default categories:", err);
    } finally {
      setLoading(false);
    }
  };

  const iconOptions = [
    "folder",
    "briefcase",
    "credit-card",
    "users",
    "shopping-bag",
    "gamepad-2",
    "mail",
    "music",
    "video",
    "cloud",
    "heart",
    "star",
  ];

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    setLoading(true);
    try {
      const { error } = await supabase.from("categories").insert({
        user_id: session.user.id,
        name: categoryName.trim(),
        icon: categoryIcon,
      });

      if (error) {
        if (error.code === "23505") {
          alert("Category with this name already exists");
        } else {
          throw error;
        }
        return;
      }

      setCategoryName("");
      setCategoryIcon("folder");
      setShowForm(false);
      onCategoriesChange();
    } catch (err) {
      console.error("Error creating category:", err);
      alert("Failed to create category");
    } finally {
      setLoading(false);
    }
  };

  const handleEditCategory = (cat) => {
    setCategoryName(cat.name);
    setCategoryIcon(cat.icon || "folder");
    setEditingId(cat.id);
    setShowForm(true);
  };

  const handleUpdateCategory = async (e) => {
    e.preventDefault();
    if (!categoryName.trim()) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from("categories")
        .update({ name: categoryName.trim(), icon: categoryIcon })
        .eq("id", editingId)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setCategoryName("");
      setCategoryIcon("folder");
      setEditingId(null);
      setShowForm(false);
      onCategoriesChange();
    } catch (err) {
      console.error("Error updating category:", err);
      alert("Failed to update category");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    try {
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", id)
        .eq("user_id", session.user.id);

      if (error) throw error;

      setDeleteConfirm(null);
      onCategoriesChange();
    } catch (err) {
      console.error("Error deleting category:", err);
      alert("Failed to delete category");
    }
  };

  const resetForm = () => {
    setCategoryName("");
    setCategoryIcon("folder");
    setEditingId(null);
    setShowForm(false);
  };

  const getIconComponent = (iconName, size = 16) => {
    const iconMap = {
      folder: FolderOpen,
      briefcase: FolderOpen,
      "credit-card": FolderOpen,
      users: FolderOpen,
      "shopping-bag": FolderOpen,
      gamepad: FolderOpen,
      mail: FolderOpen,
      music: FolderOpen,
      video: FolderOpen,
      cloud: FolderOpen,
      heart: FolderOpen,
      star: FolderOpen,
    };
    const Icon = iconMap[iconName] || FolderOpen;
    return <Icon size={size} />;
  };

  return (
    <>
      {/* Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 text-gray-300 hover:text-white transition-colors"
      >
        <Folder size={18} />
        <span className="text-sm font-medium">Manage Categories</span>
      </button>

      {/* Categories Manager Panel */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex justify-between items-center p-6 border-b border-gray-700">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Folder size={24} className="text-purple-500" />
                Manage Categories
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Categories List */}
            <div className="flex-1 overflow-y-auto p-6">
              {!showForm && (
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={() => setShowForm(true)}
                    className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Plus size={18} />
                    New Category
                  </button>
                  {categories.length === 0 && (
                    <button
                      onClick={handleCreateDefaults}
                      disabled={loading}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white py-2 rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Folder size={18} />
                      {loading ? "Creating..." : "Add Defaults"}
                    </button>
                  )}
                </div>
              )}

              {/* Add/Edit Form */}
              {showForm && (
                <form
                  onSubmit={
                    editingId ? handleUpdateCategory : handleCreateCategory
                  }
                  className="bg-gray-900 border border-gray-700 rounded-lg p-4 mb-4"
                >
                  <h3 className="text-white font-semibold mb-3">
                    {editingId ? "Edit Category" : "Create Category"}
                  </h3>
                  <input
                    type="text"
                    placeholder="Category name"
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-600 text-white px-3 py-2 rounded-lg mb-3 focus:outline-none focus:ring-2 focus:ring-purple-500"
                    autoFocus
                    required
                  />

                  {/* Icon Selector */}
                  <div className="mb-3">
                    <label className="text-gray-400 text-sm mb-2 block">
                      Icon:
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {iconOptions.map((icon) => (
                        <button
                          key={icon}
                          type="button"
                          onClick={() => setCategoryIcon(icon)}
                          className={`p-2 rounded-lg flex items-center justify-center transition-colors ${
                            categoryIcon === icon
                              ? "bg-purple-600 text-white"
                              : "bg-gray-700 text-gray-400 hover:bg-gray-600"
                          }`}
                        >
                          {getIconComponent(icon, 18)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white py-2 rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <Check size={16} />
                      {loading ? "Saving..." : editingId ? "Update" : "Create"}
                    </button>
                  </div>
                </form>
              )}

              {/* Categories List */}
              <div className="space-y-2">
                {categories.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">
                    No custom categories yet. Create one!
                  </p>
                ) : (
                  categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="bg-gray-900 border border-gray-700 rounded-lg p-3 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-purple-400">
                          {getIconComponent(cat.icon || "folder")}
                        </span>
                        <span className="text-white font-medium">
                          {cat.name}
                        </span>
                      </div>

                      {deleteConfirm === cat.id ? (
                        <div className="flex items-center gap-2">
                          <span className="text-yellow-400 text-xs flex items-center gap-1">
                            <AlertTriangle size={14} />
                            Delete?
                          </span>
                          <button
                            onClick={() => handleDeleteCategory(cat.id)}
                            className="text-red-400 hover:text-red-300 text-sm"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(null)}
                            className="text-gray-400 hover:text-white text-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleEditCategory(cat)}
                            className="p-1 text-gray-400 hover:text-blue-500 transition-colors"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(cat.id)}
                            className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
