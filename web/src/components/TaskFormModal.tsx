import { useEffect, useState } from "react";
import { Calendar, FolderKanban, Repeat, Sun, X } from "lucide-react";
import {
  PRIORITY_LABELS,
  type Task,
  type TaskPriority,
  type TaskScope,
} from "@/types/task";
import { getTaskScope } from "@/lib/db";
import { getTodayDateString } from "@/lib/date-utils";

interface TaskFormModalProps {
  open: boolean;
  initialTask?: Task | null;
  defaultScope?: TaskScope;
  defaultGroup?: string;
  onClose: () => void;
  onSave: (data: {
    title: string;
    description: string | null;
    priority: TaskPriority;
    category: string;
    group: string | null;
    scope: TaskScope;
    scheduledDate: string | null;
    dueDate: string | null;
    dueTime: string | null;
    reminderAt: string | null;
  }) => Promise<void>;
}

export function TaskFormModal({
  open,
  initialTask,
  defaultScope = "today",
  defaultGroup = "",
  onClose,
  onSave,
}: TaskFormModalProps) {
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState<TaskScope>(defaultScope);
  const [group, setGroup] = useState(defaultGroup);
  const [scheduledDate, setScheduledDate] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("none");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialTask) {
      setTitle(initialTask.title);
      setScope(getTaskScope(initialTask));
      setGroup(initialTask.group ?? "");
      setScheduledDate(initialTask.scheduledDate ?? "");
      setPriority(initialTask.priority);
    } else {
      setTitle("");
      setScope(defaultScope);
      setGroup(defaultGroup);
      setScheduledDate("");
      setPriority("none");
    }
  }, [open, initialTask, defaultScope, defaultGroup]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Task title is required.");
      return;
    }
    setSaving(true);
    try {
      const resolvedGroup =
        scope === "daily"
          ? "Daily"
          : scope === "today"
          ? "Today"
          : group.trim() || "General";

      await onSave({
        title: trimmed,
        description: null,
        priority,
        category: resolvedGroup,
        group: resolvedGroup,
        scope,
        scheduledDate:
          scope === "today"
            ? getTodayDateString()
            : scope === "list"
            ? scheduledDate || null
            : null,
        dueDate: null,
        dueTime: null,
        reminderAt: null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save task.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialTask ? "Edit Task" : "New Task"}
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold">
            {initialTask ? "Edit Task" : "New Task"}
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

          {/* Clean 3-way Type Selector */}
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Where does this belong?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "daily", label: "Daily", desc: "Every day", icon: Repeat },
                  { id: "today", label: "Today", desc: "Only today", icon: Sun },
                  { id: "list", label: "List", desc: "Separate group", icon: FolderKanban },
                ] as const
              ).map(({ id, label, desc, icon: Icon }) => {
                const active = scope === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScope(id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center transition-all ${
                      active
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500/30 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="text-xs font-semibold">{label}</span>
                    <span className="text-[10px] opacity-75">{desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Task *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                scope === "daily"
                  ? "e.g. Solve 2 DSA problems"
                  : scope === "today"
                  ? "e.g. Finish API integration"
                  : "e.g. Spam classifier project"
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {scope === "list" && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  List / Group Name
                </label>
                <input
                  type="text"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="e.g. ML Projects, Assignments"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Plan for a day (optional — stays in List &amp; mirrors in Today)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduledDate(getTodayDateString())}
                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      scheduledDate === getTodayDateString()
                        ? "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
                        : "border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Today
                  </button>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    aria-label="Pick target date"
                    className="flex-1 min-w-[140px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                  {scheduledDate && (
                    <button
                      type="button"
                      onClick={() => setScheduledDate("")}
                      className="text-xs font-medium text-slate-500 hover:text-rose-600"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Priority (checkbox accent)
            </label>
            <div className="flex gap-1.5">
              {(Object.keys(PRIORITY_LABELS) as TaskPriority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                    priority === p
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  {PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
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
              disabled={saving || !title.trim()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : initialTask ? "Save" : "Add Task"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
