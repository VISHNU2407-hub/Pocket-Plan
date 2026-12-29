import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderCog,
  Globe,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createCollectionItem,
  db,
  deleteCollectionItem,
  ensureDefaultCollectionCategories,
  updateCollectionItem,
} from "@/lib/db";
import {
  COLLECTION_STATUS_LABELS,
  getSafeExternalUrl,
  getUrlPlatform,
  type CollectionItem,
  type CollectionStatus,
} from "@/types/collection";
import { CollectionItemModal } from "@/components/CollectionItemModal";
import { CategoryManagerModal } from "@/components/CategoryManagerModal";

type SortMode = "recent" | "alpha_asc" | "alpha_desc";

const STATUS_BADGE: Record<CollectionStatus, string> = {
  not_started:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  in_progress:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900",
  completed:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900",
};

export function CollectionPage() {
  const [initializing, setInitializing] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | CollectionStatus>("all");
  const [sortBy, setSortBy] = useState<SortMode>("recent");

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CollectionItem | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        await ensureDefaultCollectionCategories();
      } finally {
        setInitializing(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage]);

  const notify = (message: string, isError = false) => {
    setToast({ message, isError });
  };

  const categories =
    useLiveQuery(() => db.collectionCategories.orderBy("createdAt").toArray(), []) ?? [];
  const items =
    useLiveQuery(() => db.collections.toArray(), []) ?? [];

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const itemCountsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  // Reset category filter if that category was deleted
  useEffect(() => {
    if (
      categoryFilter !== "all" &&
      categories.length > 0 &&
      !categories.some((c) => c.id === categoryFilter)
    ) {
      setCategoryFilter("all");
    }
  }, [categories, categoryFilter]);

  // Real calculated dashboard metrics
  const metrics = useMemo(() => {
    let notStarted = 0;
    let inProgress = 0;
    let completed = 0;
    for (const item of items) {
      if (item.status === "not_started") notStarted++;
      else if (item.status === "in_progress") inProgress++;
      else if (item.status === "completed") completed++;
    }
    return {
      total: items.length,
      notStarted,
      inProgress,
      completed,
    };
  }, [items]);

  const recentlyAdded = useMemo(() => {
    return [...items]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (categoryFilter !== "all" && item.categoryId !== categoryFilter) {
          return false;
        }
        if (statusFilter !== "all" && item.status !== statusFilter) {
          return false;
        }
        if (q) {
          const inTitle = item.title.toLowerCase().includes(q);
          const inDesc = (item.description ?? "").toLowerCase().includes(q);
          const inTags = item.tags.some((t) => t.toLowerCase().includes(q));
          const inUrl = (item.url ?? "").toLowerCase().includes(q);
          return inTitle || inDesc || inTags || inUrl;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "alpha_asc") return a.title.localeCompare(b.title);
        if (sortBy === "alpha_desc") return b.title.localeCompare(a.title);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [items, categoryFilter, statusFilter, search, sortBy]);

  const handleSaveItem = async (data: {
    title: string;
    url: string | null;
    description: string | null;
    imageDataUrl: string | null;
    categoryId: string;
    tags: string[];
    status: CollectionStatus;
  }) => {
    if (editingItem) {
      await updateCollectionItem(editingItem.id, data);
      notify("Collection item updated.");
    } else {
      await createCollectionItem(data);
      notify("Saved to My Collection.");
    }
  };

  const handleStatusChange = async (item: CollectionItem, status: CollectionStatus) => {
    try {
      await updateCollectionItem(item.id, { status });
      notify(`Status set to ${COLLECTION_STATUS_LABELS[status]}.`);
    } catch {
      notify("Failed to update status.", true);
    }
  };

  const handleCategoryMove = async (item: CollectionItem, categoryId: string) => {
    try {
      await updateCollectionItem(item.id, { categoryId });
      notify(`Moved to ${categoryMap.get(categoryId) ?? "category"}.`);
    } catch {
      notify("Failed to move item.", true);
    }
  };

  const handleDeleteItem = async (item: CollectionItem) => {
    if (!window.confirm(`Delete "${item.title}" from your collection?`)) return;
    try {
      await deleteCollectionItem(item.id);
      notify("Item deleted.");
    } catch {
      notify("Failed to delete item.", true);
    }
  };

  const formatSavedDate = (iso: string) => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  if (initializing) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Loading collection...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Feedback Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg ${
            toast.isError
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-5 sm:p-6 text-white shadow-lg shadow-indigo-500/20">
        <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-10 left-1/3 h-32 w-32 rounded-full bg-sky-300/20 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">My Collection</h1>
            <p className="mt-0.5 text-sm text-indigo-100">
              Save reels, YouTube videos, articles, screenshots, and notes — stored privately offline.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/25 transition-colors"
            >
              <FolderCog className="h-4 w-4" />
              Categories
            </button>
          </div>
        </div>
      </div>

      {/* Live Collection Dashboard Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard
          label="Total Saved"
          value={metrics.total}
          tint="from-indigo-50 to-white border-indigo-200/70 dark:from-indigo-950/40 dark:to-slate-900 dark:border-indigo-900/50"
          icon={<Bookmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
          onClick={() => setStatusFilter("all")}
        />
        <MetricCard
          label="Not Started"
          value={metrics.notStarted}
          tint="from-slate-50 to-white border-slate-200/80 dark:from-slate-800/40 dark:to-slate-900 dark:border-slate-700/60"
          icon={<Clock className="h-4 w-4 text-slate-600 dark:text-slate-400" />}
          onClick={() => setStatusFilter("not_started")}
        />
        <MetricCard
          label="In Progress"
          value={metrics.inProgress}
          tint="from-amber-50 to-white border-amber-200/70 dark:from-amber-950/40 dark:to-slate-900 dark:border-amber-900/50"
          icon={<Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
          onClick={() => setStatusFilter("in_progress")}
        />
        <MetricCard
          label="Completed"
          value={metrics.completed}
          tint="from-emerald-50 to-white border-emerald-200/70 dark:from-emerald-950/40 dark:to-slate-900 dark:border-emerald-900/50"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
          onClick={() => setStatusFilter("completed")}
        />
      </div>

      {/* Items by Category summary chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("all")}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
            categoryFilter === "all"
              ? "bg-indigo-600 text-white shadow-xs"
              : "border border-slate-200 bg-white/80 text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          }`}
        >
          <span>All Categories</span>
          <span className="opacity-80">{metrics.total}</span>
        </button>
        {categories.map((cat) => {
          const count = itemCountsByCategory[cat.id] ?? 0;
          const active = categoryFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(active ? "all" : cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                active
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "border border-slate-200 bg-white/80 text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <span>{cat.name}</span>
              <span className="opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Recently Added strip (only when items exist) */}
      {recentlyAdded.length > 0 && search === "" && categoryFilter === "all" && statusFilter === "all" && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Recently Added
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {recentlyAdded.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEditingItem(item);
                  setItemModalOpen(true);
                }}
                className="flex flex-col items-start rounded-xl border border-slate-200/80 bg-white/80 p-3 text-left hover:border-indigo-300 hover:shadow-xs transition-all dark:border-slate-800 dark:bg-slate-900/80"
              >
                <span className="text-xs font-semibold line-clamp-1 text-slate-800 dark:text-slate-100">
                  {item.title}
                </span>
                <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {categoryMap.get(item.categoryId) ?? "Uncategorized"} ·{" "}
                  {COLLECTION_STATUS_LABELS[item.status]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, notes, or tags..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | CollectionStatus)
          }
          aria-label="Filter by status"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All Statuses</option>
          {(Object.keys(COLLECTION_STATUS_LABELS) as CollectionStatus[]).map((s) => (
            <option key={s} value={s}>
              {COLLECTION_STATUS_LABELS[s]}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          aria-label="Sort items"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="recent">Sort: Recently Added</option>
          <option value="alpha_asc">Sort: A → Z</option>
          <option value="alpha_desc">Sort: Z → A</option>
        </select>
      </div>

      {/* Collection Cards / Empty States */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <Bookmark className="h-9 w-9 mx-auto text-indigo-500/70 mb-3" />
          <h3 className="text-base font-semibold">Your collection is empty</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Save Instagram reels, YouTube videos, articles, screenshots, or personal notes.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setItemModalOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Add First Item
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No items match your current search or filters.
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setCategoryFilter("all");
              setStatusFilter("all");
            }}
            className="ml-2 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const safeUrl = getSafeExternalUrl(item.url);
            const platform = getUrlPlatform(safeUrl);
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-xs hover:shadow-md transition-all dark:border-slate-800 dark:bg-slate-900"
              >
                {item.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxImage({
                        src: item.imageDataUrl!,
                        title: item.title,
                      })
                    }
                    className="block w-full overflow-hidden bg-slate-100 dark:bg-slate-950"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-44 w-full object-cover hover:scale-[1.02] transition-transform"
                    />
                  </button>
                )}

                <div className="flex flex-1 flex-col p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Saved {formatSavedDate(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open original URL"
                          title="Open link in new tab"
                          className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(item);
                          setItemModalOpen(true);
                        }}
                        aria-label="Edit item"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item)}
                        aria-label="Delete item"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {platform && safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold hover:opacity-85 ${platform.style}`}
                    >
                      <Globe className="h-3 w-3" />
                      {platform.label}
                    </a>
                  )}

                  {item.description && (
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-3 whitespace-pre-wrap">
                      {item.description}
                    </p>
                  )}

                  {item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setSearch(search.toLowerCase() === tag.toLowerCase() ? "" : tag)
                          }
                          title={`Filter by #${tag}`}
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            search.toLowerCase() === tag.toLowerCase()
                              ? "bg-indigo-600 text-white"
                              : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                          }`}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Quick Inline Status & Category Controls */}
                  <div className="mt-auto pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
                    <select
                      value={item.status}
                      onChange={(e) =>
                        void handleStatusChange(item, e.target.value as CollectionStatus)
                      }
                      aria-label={`Status for ${item.title}`}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none ${STATUS_BADGE[item.status]}`}
                    >
                      {(Object.keys(COLLECTION_STATUS_LABELS) as CollectionStatus[]).map(
                        (s) => (
                          <option key={s} value={s}>
                            {COLLECTION_STATUS_LABELS[s]}
                          </option>
                        )
                      )}
                    </select>

                    <select
                      value={item.categoryId}
                      onChange={(e) => void handleCategoryMove(item, e.target.value)}
                      aria-label={`Category for ${item.title}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <CollectionItemModal
        open={itemModalOpen}
        categories={categories}
        initialItem={editingItem}
        defaultCategoryId={categoryFilter !== "all" ? categoryFilter : undefined}
        onClose={() => setItemModalOpen(false)}
        onSave={handleSaveItem}
      />

      <CategoryManagerModal
        open={catModalOpen}
        categories={categories}
        itemCounts={itemCountsByCategory}
        onClose={() => setCatModalOpen(false)}
        onNotify={notify}
      />

      {/* Image Preview Lightbox */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${lightboxImage.title}`}
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full rounded-2xl bg-slate-900 p-2 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close preview"
              className="absolute top-4 right-4 rounded-full bg-slate-950/70 p-1.5 text-white hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="max-h-[80vh] w-full rounded-xl object-contain"
            />
            <p className="px-3 py-2 text-center text-xs text-slate-300">
              {lightboxImage.title}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tint,
  onClick,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  tint: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-2xl border bg-gradient-to-br p-4 shadow-xs hover:shadow-sm transition-all ${tint}`}
    >
      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <p className="mt-1.5 text-2xl font-bold tracking-tight">{value}</p>
    </button>
  );
}
