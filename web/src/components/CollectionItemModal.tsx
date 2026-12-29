import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import {
  COLLECTION_STATUS_LABELS,
  isValidHttpUrl,
  normalizeHttpUrl,
  type CollectionCategory,
  type CollectionItem,
  type CollectionStatus,
} from "@/types/collection";
import { compressImageToDataUrl } from "@/lib/image-utils";

interface CollectionItemModalProps {
  open: boolean;
  categories: CollectionCategory[];
  initialItem?: CollectionItem | null;
  defaultCategoryId?: string;
  onClose: () => void;
  onSave: (data: {
    title: string;
    url: string | null;
    description: string | null;
    imageDataUrl: string | null;
    categoryId: string;
    tags: string[];
    status: CollectionStatus;
  }) => Promise<void>;
}

export function CollectionItemModal({
  open,
  categories,
  initialItem,
  defaultCategoryId,
  onClose,
  onSave,
}: CollectionItemModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const lastItemIdRef = useRef<string | null>(null);
  const imageOpIdRef = useRef(0);

  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<CollectionStatus>("not_started");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only reset form when modal transitions open or switches to a different item
  // (never when `categories` live query returns a new array reference)
  useEffect(() => {
    const currentItemId = initialItem?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const itemChanged = open && currentItemId !== lastItemIdRef.current;

    if (justOpened || itemChanged) {
      setError(null);
      setTagInput("");
      if (initialItem) {
        setTitle(initialItem.title);
        setUrl(initialItem.url ?? "");
        setDescription(initialItem.description ?? "");
        setCategoryId(initialItem.categoryId);
        setStatus(initialItem.status);
        setTags(initialItem.tags);
        setImageDataUrl(initialItem.imageDataUrl);
      } else {
        setTitle("");
        setUrl("");
        setDescription("");
        setCategoryId(
          defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)
            ? defaultCategoryId
            : categories[0]?.id ?? ""
        );
        setStatus("not_started");
        setTags([]);
        setImageDataUrl(null);
      }
    }

    wasOpenRef.current = open;
    lastItemIdRef.current = open ? currentItemId : null;
  }, [open, initialItem, defaultCategoryId, categories]);

  // If categoryId becomes empty/missing while categories load, pick the first available
  useEffect(() => {
    if (!open) return;
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [open, categoryId, categories]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            void handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open]);

  if (!open) return null;

  const handleImageFile = async (file: File) => {
    const opId = ++imageOpIdRef.current;
    setError(null);
    setProcessingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (opId === imageOpIdRef.current) {
        setImageDataUrl(dataUrl);
      }
    } catch (err) {
      if (opId === imageOpIdRef.current) {
        setError(err instanceof Error ? err.message : "Failed to process image.");
      }
    } finally {
      if (opId === imageOpIdRef.current) {
        setProcessingImage(false);
      }
    }
  };

  const addTag = (raw: string) => {
    const cleaned = raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (cleaned.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const t of cleaned) {
        if (!next.some((e) => e.toLowerCase() === t.toLowerCase())) {
          next.push(t);
        }
      }
      return next;
    });
    setTagInput("");
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Title is required.");
      return;
    }

    const rawUrl = url.trim();
    if (rawUrl && !isValidHttpUrl(rawUrl)) {
      setError("Enter a valid website link (e.g. youtube.com/... or https://...).");
      return;
    }
    const normalizedUrl = rawUrl ? normalizeHttpUrl(rawUrl) : "";

    if (!categoryId) {
      setError("Please select or create a category first.");
      return;
    }

    const finalTags = [...tags];
    if (tagInput.trim()) {
      for (const part of tagInput.split(",").map((p) => p.trim()).filter(Boolean)) {
        if (!finalTags.some((e) => e.toLowerCase() === part.toLowerCase())) {
          finalTags.push(part);
        }
      }
    }

    setSaving(true);
    try {
      await onSave({
        title: trimmedTitle,
        url: normalizedUrl || null,
        description: description.trim() || null,
        imageDataUrl,
        categoryId,
        tags: finalTags,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialItem ? "Edit Collection Item" : "Add to My Collection"}
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold">
            {initialItem ? "Edit Collection Item" : "Add to My Collection"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. System Design Interview Guide"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              URL (optional)
            </label>
            <input
              type="text"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="youtube.com/..., instagram.com/..., or article link"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CollectionStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              >
                {(Object.keys(COLLECTION_STATUS_LABELS) as CollectionStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {COLLECTION_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description / Personal Notes (optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write your notes, key takeaway, or why you saved this..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {/* Custom Tags */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Tags (press Enter or comma to add)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="e.g. react, interview, tutorial"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="rounded-full p-0.5 hover:bg-indigo-200/70 dark:hover:bg-indigo-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Image Attachment */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Image / Screenshot (optional · saved locally in browser)
            </label>
            {imageDataUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                <img
                  src={imageDataUrl}
                  alt="Attachment preview"
                  className="max-h-48 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setImageDataUrl(null)}
                  aria-label="Remove image"
                  className="absolute top-2 right-2 rounded-lg bg-slate-900/75 p-1.5 text-white hover:bg-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={processingImage}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-5 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-500"
              >
                {processingImage ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Compressing image...
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" />
                    Upload image or paste screenshot (Ctrl+V)
                  </>
                )}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImageFile(file);
                e.target.value = "";
              }}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || processingImage}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {initialItem ? "Save Changes" : "Save Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
