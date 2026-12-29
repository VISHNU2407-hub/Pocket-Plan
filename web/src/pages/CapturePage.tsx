import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  FolderKanban,
  ImagePlus,
  Loader2,
  Repeat,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { compressImageToDataUrl } from "@/lib/image-utils";
import { getTodayDateString } from "@/lib/date-utils";
import { createTasksBulk } from "@/lib/db";
import { getGroupTheme } from "@/lib/group-theme";
import type { TaskPriority, TaskScope } from "@/types/task";

interface UploadedImage {
  id: string;
  dataUrl: string;
}

interface ReviewItem {
  id: string;
  selected: boolean;
  title: string;
  description: string | null;
  scheduledDate: string | null; // optional date for "list" items (mirrors into Today!)
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  category: string;
  scope: TaskScope;
  sourceExcerpt: string | null;
  uncertaintyNote: string | null;
}

interface ReviewGroup {
  groupId: string; // stable React key so renaming never loses focus
  name: string;
  items: ReviewItem[];
}

interface ExtractApiResponse {
  context_summary?: string;
  model?: string;
  tasks?: Array<{
    title: string;
    description: string | null;
    due_date: string | null;
    due_time: string | null;
    priority: TaskPriority;
    category: string;
    group: string;
    scope?: TaskScope;
    source_excerpt: string | null;
    uncertainty_note: string | null;
  }>;
  error?: string;
}

export function CapturePage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [images, setImages] = useState<UploadedImage[]>([]);
  const [userHint, setUserHint] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextSummary, setContextSummary] = useState<string | null>(null);
  const [groups, setGroups] = useState<ReviewGroup[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    setError(null);
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) {
      setError("Please select valid image files (JPEG, PNG, WebP).");
      return;
    }

    const settled = await Promise.allSettled(
      list.slice(0, 3).map(async (file) => ({
        id: crypto.randomUUID(),
        dataUrl: await compressImageToDataUrl(file),
      }))
    );

    const succeeded: UploadedImage[] = [];
    const failedMessages: string[] = [];
    for (const r of settled) {
      if (r.status === "fulfilled") succeeded.push(r.value);
      else failedMessages.push(r.reason instanceof Error ? r.reason.message : "Failed to process image.");
    }

    if (failedMessages.length > 0) {
      setError(failedMessages[0]);
    }

    if (succeeded.length > 0) {
      setImages((prev) => {
        const remaining = 3 - prev.length;
        if (remaining <= 0) {
          setError("You can attach up to 3 images per extraction.");
          return prev;
        }
        return [...prev, ...succeeded.slice(0, remaining)];
      });
    }
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA") &&
        !(e.clipboardData?.files?.length)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        void handleFiles(pastedFiles);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFiles]);

  const handleExtract = async () => {
    if (images.length === 0) return;
    setExtracting(true);
    setError(null);
    setContextSummary(null);
    setGroups([]);

    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: images.map((i) => i.dataUrl),
          userHint: userHint.trim() || undefined,
          currentDate: getTodayDateString(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });

      const rawText = await res.text();
      let data: ExtractApiResponse;
      try {
        data = JSON.parse(rawText) as ExtractApiResponse;
      } catch {
        throw new Error(`Unexpected server response (HTTP ${res.status}).`);
      }

      if (!res.ok) {
        throw new Error(data.error || `Extraction failed (${res.status}).`);
      }

      const groupMap = new Map<string, ReviewGroup>();
      for (const t of data.tasks ?? []) {
        const gName = t.group?.trim() || t.category || "General";
        let grp = groupMap.get(gName);
        if (!grp) {
          grp = { groupId: crypto.randomUUID(), name: gName, items: [] };
          groupMap.set(gName, grp);
        }
        grp.items.push({
          id: crypto.randomUUID(),
          selected: true,
          title: t.title,
          description: t.description,
          scheduledDate: null,
          dueDate: t.due_date,
          dueTime: t.due_time,
          priority: t.priority,
          category: t.category || "General",
          scope: t.scope === "daily" || t.scope === "today" ? t.scope : "list",
          sourceExcerpt: t.source_excerpt,
          uncertaintyNote: t.uncertainty_note,
        });
      }

      setContextSummary(data.context_summary ?? "Extracted tasks.");
      setGroups(Array.from(groupMap.values()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract tasks.");
    } finally {
      setExtracting(false);
    }
  };

  const resetCapture = () => {
    setImages([]);
    setUserHint("");
    setError(null);
    setContextSummary(null);
    setGroups([]);
  };

  const renameGroup = (groupId: string, nextName: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.groupId === groupId ? { ...g, name: nextName } : g))
    );
  };

  const setGroupScope = (groupId: string, scope: TaskScope) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.groupId === groupId
          ? { ...g, items: g.items.map((item) => ({ ...item, scope })) }
          : g
      )
    );
  };

  const setAllScope = (scope: TaskScope) => {
    setGroups((prev) =>
      prev.map((g) => ({
        ...g,
        items: g.items.map((item) => ({ ...item, scope })),
      }))
    );
  };

  const toggleGroupSelection = (groupId: string, checked: boolean) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.groupId === groupId
          ? { ...g, items: g.items.map((item) => ({ ...item, selected: checked })) }
          : g
      )
    );
  };

  const updateItem = (groupId: string, itemId: string, patch: Partial<ReviewItem>) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.groupId === groupId
          ? {
              ...g,
              items: g.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
          : g
      )
    );
  };

  const removeItem = (groupId: string, itemId: string) => {
    setGroups((prev) =>
      prev
        .map((g) =>
          g.groupId === groupId
            ? { ...g, items: g.items.filter((item) => item.id !== itemId) }
            : g
        )
        .filter((g) => g.items.length > 0)
    );
  };

  const totalItems = groups.reduce((acc, g) => acc + g.items.length, 0);
  const selectedEntries = groups.flatMap((g) =>
    g.items
      .filter((item) => item.selected && item.title.trim())
      .map((item) => ({ groupName: g.name.trim() || item.category || "General", item }))
  );

  const handleSaveSelected = async () => {
    if (selectedEntries.length === 0) return;
    setError(null);
    setSaving(true);
    try {
      await createTasksBulk(
        selectedEntries.map(({ groupName, item }) => {
          const resolvedGroup =
            item.scope === "daily"
              ? "Daily"
              : item.scope === "today"
              ? "Today"
              : groupName;
          return {
            title: item.title.trim(),
            description: item.description?.trim() || null,
            priority: item.priority,
            category: item.category || "General",
            group: resolvedGroup,
            scope: item.scope,
            scheduledDate:
              item.scope === "today"
                ? getTodayDateString()
                : item.scope === "list"
                ? item.scheduledDate || null
                : null,
            dueDate: item.dueDate || null,
            dueTime: item.dueTime || null,
            reminderAt: null,
            source: "ai_image",
            sourceExcerpt: item.sourceExcerpt,
          };
        })
      );
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save tasks locally.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Capture</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Upload or paste (<kbd className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] dark:bg-slate-800">Ctrl+V</kbd>) an image, then choose{" "}
          <span className="font-medium text-indigo-600 dark:text-indigo-400">Daily</span>,{" "}
          <span className="font-medium text-amber-600 dark:text-amber-400">Today</span>, or{" "}
          <span className="font-medium text-emerald-600 dark:text-emerald-400">List</span>.
        </p>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
          dragActive
            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
            : "border-slate-300 bg-white/85 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-indigo-500"
        }`}
      >
        <ImagePlus className="h-8 w-8 text-indigo-500 mb-2" />
        <p className="text-sm font-medium">
          Click to upload, drag & drop, or paste image(s)
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Auto-compressed locally · Max 3 images
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Previews */}
      {images.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
              >
                <img
                  src={img.dataUrl}
                  alt={`Uploaded preview ${idx + 1}`}
                  className="h-44 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() =>
                    setImages((prev) => prev.filter((item) => item.id !== img.id))
                  }
                  aria-label="Remove image"
                  className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={userHint}
              onChange={(e) => setUserHint(e.target.value)}
              placeholder="Optional note (e.g., 'Daily routine' or 'ML Projects')"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={handleExtract}
              disabled={extracting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {extracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Extracting...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Extract Tasks
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          {error.toLowerCase().includes("groq_api_key") && (
            <Link
              to="/settings"
              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Open Settings
            </Link>
          )}
        </div>
      )}

      {/* Clean Review + Destination Selector */}
      {contextSummary && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-slate-800 dark:text-slate-200">
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                  Found {totalItems} task(s) in {groups.length} group(s)
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {contextSummary}
                </p>
              </div>
              {groups.length > 0 && (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={resetCapture}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Start Over
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSelected}
                    disabled={saving || selectedEntries.length === 0}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-40"
                  >
                    <Check className="h-4 w-4" />
                    {saving ? "Saving..." : `Save ${selectedEntries.length} Task(s)`}
                  </button>
                </div>
              )}
            </div>

            {groups.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-indigo-200/60 dark:border-indigo-900/60">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Send all to:
                </span>
                <ScopeButtons onPick={setAllScope} />
              </div>
            )}
          </div>

          {groups.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((grp, idx) => {
                const allSelected = grp.items.every((i) => i.selected);
                const selectedCount = grp.items.filter((i) => i.selected).length;
                const theme = getGroupTheme(grp.name || "General", idx);
                const firstScope = grp.items[0]?.scope ?? "list";
                const allSameScope = grp.items.every((i) => i.scope === firstScope);

                return (
                  <div
                    key={grp.groupId}
                    className={`rounded-2xl border p-4 shadow-sm ${theme.card}`}
                  >
                    <div className={`pb-3 mb-2 border-b ${theme.headerBorder} space-y-2.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={(e) =>
                              toggleGroupSelection(grp.groupId, e.target.checked)
                            }
                            aria-label={`Select all in ${grp.name}`}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.dot}`} />
                          <input
                            type="text"
                            value={grp.name}
                            onChange={(e) => renameGroup(grp.groupId, e.target.value)}
                            placeholder="Group name..."
                            aria-label="Rename group"
                            className={`flex-1 min-w-0 bg-transparent text-sm font-bold outline-none focus:rounded focus:bg-white focus:px-1.5 focus:ring-1 focus:ring-indigo-400 dark:focus:bg-slate-950 ${theme.title}`}
                          />
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badge}`}>
                          {selectedCount}/{grp.items.length}
                        </span>
                      </div>

                      <ScopeButtons
                        activeScope={allSameScope ? firstScope : undefined}
                        onPick={(scope) => setGroupScope(grp.groupId, scope)}
                      />
                    </div>

                    <ul className="space-y-1.5">
                      {grp.items.map((item) => {
                        const todayStr = getTodayDateString();
                        const isTodayPicked = item.scheduledDate === todayStr;
                        return (
                          <li
                            key={item.id}
                            className={`group rounded-lg px-2 py-1.5 transition-colors hover:bg-white/70 dark:hover:bg-slate-800/60 ${
                              item.selected ? "" : "opacity-50"
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={item.selected}
                                onChange={(e) =>
                                  updateItem(grp.groupId, item.id, {
                                    selected: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <input
                                type="text"
                                value={item.title}
                                onChange={(e) =>
                                  updateItem(grp.groupId, item.id, { title: e.target.value })
                                }
                                className="flex-1 min-w-0 bg-transparent text-sm text-slate-800 outline-none focus:rounded focus:bg-white focus:px-2 focus:ring-1 focus:ring-indigo-400 dark:text-slate-100 dark:focus:bg-slate-950"
                              />
                              <button
                                type="button"
                                onClick={() => removeItem(grp.groupId, item.id)}
                                aria-label="Remove task"
                                className="shrink-0 rounded p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-600 group-hover:text-slate-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {item.scope === "list" && (
                              <div className="mt-1 pl-6 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateItem(grp.groupId, item.id, {
                                      scheduledDate: isTodayPicked ? null : todayStr,
                                    })
                                  }
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                    isTodayPicked
                                      ? "border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-300"
                                      : "border-slate-200 bg-white/80 text-slate-500 hover:border-amber-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                                  }`}
                                >
                                  Today
                                </button>
                                <input
                                  type="date"
                                  value={item.scheduledDate ?? ""}
                                  onChange={(e) =>
                                    updateItem(grp.groupId, item.id, {
                                      scheduledDate: e.target.value || null,
                                    })
                                  }
                                  aria-label={`Schedule date for ${item.title}`}
                                  className="rounded-md border border-slate-200 bg-white/80 px-1.5 py-0.5 text-[10px] text-slate-600 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                />
                                {item.scheduledDate && !isTodayPicked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateItem(grp.groupId, item.id, {
                                        scheduledDate: null,
                                      })
                                    }
                                    className="text-[10px] text-slate-400 hover:text-rose-600"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ScopeButtons({
  activeScope,
  onPick,
}: {
  activeScope?: TaskScope;
  onPick: (scope: TaskScope) => void;
}) {
  return (
    <div className="inline-flex gap-1 rounded-lg bg-white/80 p-0.5 border border-slate-200/70 dark:bg-slate-900/80 dark:border-slate-700/70">
      {(
        [
          { id: "daily", label: "Daily", icon: Repeat },
          { id: "today", label: "Today", icon: Sun },
          { id: "list", label: "List", icon: FolderKanban },
        ] as const
      ).map(({ id, label, icon: Icon }) => {
        const active = activeScope === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onPick(id)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
              active
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
