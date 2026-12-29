import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import type { CollectionCategory } from "@/types/collection";
import {
  createCollectionCategory,
  deleteCollectionCategory,
  renameCollectionCategory,
} from "@/lib/db";

interface CategoryManagerModalProps {
  open: boolean;
  categories: CollectionCategory[];
  itemCounts: Record<string, number>;
  onClose: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function CategoryManagerModal({
  open,
  categories,
  itemCounts,
  onClose,
  onNotify,
}: CategoryManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deletingCat, setDeletingCat] = useState<CollectionCategory | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Reset transient modal state whenever modal closes/opens
  useEffect(() => {
    if (!open) {
      setNewName("");
      setEditingId(null);
      setEditingName("");
      setDeletingCat(null);
      setMoveTargetId("");
      setError(null);
      setBusy(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        if (editingId) {
          setEditingId(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, editingId, onClose]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) {
      setError("Enter a category name.");
      return;
    }
    setBusy(true);
    try {
      await createCollectionCategory(newName);
      setNewName("");
      onNotify("Category created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create category.");
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async (id: string) => {
    setError(null);
    setBusy(true);
    try {
      await renameCollectionCategory(id, editingName);
      setEditingId(null);
      setEditingName("");
      onNotify("Category renamed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename category.");
    } finally {
      setBusy(false);
    }
  };

  const startDelete = (cat: CollectionCategory) => {
    setError(null);
    setEditingId(null);
    const others = categories.filter((c) => c.id !== cat.id);
    setDeletingCat(cat);
    setMoveTargetId(others[0]?.id ?? "");
  };

  const confirmDelete = async (deleteItemsInstead: boolean) => {
    if (!deletingCat) return;
    setError(null);
    const count = itemCounts[deletingCat.id] ?? 0;

    if (!deleteItemsInstead && count > 0 && !moveTargetId) {
      setError("Select a category to move the items into.");
      return;
    }

    setBusy(true);
    try {
      const target = deleteItemsInstead ? null : moveTargetId;
      await deleteCollectionCategory(deletingCat.id, target);
      if (count > 0 && target) {
        onNotify(`Deleted "${deletingCat.name}" and moved ${count} item(s).`);
      } else if (count > 0) {
        onNotify(`Deleted "${deletingCat.name}" and its ${count} item(s).`);
      } else {
        onNotify(`Deleted "${deletingCat.name}".`);
      }
      setDeletingCat(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage Categories"
      onClick={() => {
        if (!busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold">Manage Categories</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Create new */}
        <form onSubmit={handleCreate} className="flex gap-2 mb-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New category name..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        {/* Delete confirmation inline box */}
        {deletingCat && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-2.5 dark:border-rose-900 dark:bg-rose-950/40">
            <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
              Delete &ldquo;{deletingCat.name}&rdquo;?
            </p>
            {(itemCounts[deletingCat.id] ?? 0) > 0 ? (
              <>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  This category has {itemCounts[deletingCat.id]} saved item(s). Choose where to move them:
                </p>
                {categories.length > 1 && (
                  <select
                    value={moveTargetId}
                    onChange={(e) => setMoveTargetId(e.target.value)}
                    className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-rose-800 dark:bg-slate-900"
                  >
                    {categories
                      .filter((c) => c.id !== deletingCat.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          Move to: {c.name}
                        </option>
                      ))}
                  </select>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {categories.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void confirmDelete(false)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Move &amp; Delete Category
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void confirmDelete(true)}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                  >
                    Delete Items Too
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingCat(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirmDelete(true)}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingCat(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}

        {/* List */}
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {categories.map((cat) => {
            const isEditing = editingId === cat.id;
            const count = itemCounts[cat.id] ?? 0;
            return (
              <li key={cat.id} className="flex items-center justify-between gap-2 py-2.5">
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleRename(cat.id);
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setEditingId(null);
                        }
                      }}
                      className="flex-1 rounded-lg border border-indigo-400 bg-white px-2.5 py-1 text-sm outline-none dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRename(cat.id)}
                      aria-label="Save name"
                      className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                      className="rounded-lg border border-slate-300 p-1.5 text-slate-500 dark:border-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium truncate">{cat.name}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {count}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditingName(cat.name);
                          setDeletingCat(null);
                          setError(null);
                        }}
                        aria-label={`Rename ${cat.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startDelete(cat)}
                        disabled={categories.length <= 1}
                        title={
                          categories.length <= 1
                            ? "Keep at least one category"
                            : `Delete ${cat.name}`
                        }
                        aria-label={`Delete ${cat.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
