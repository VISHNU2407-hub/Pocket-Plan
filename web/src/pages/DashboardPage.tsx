import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowRight,
  Check,
  FolderKanban,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  clearCompletedInTasks,
  createTask,
  db,
  deleteTask,
  getTaskScope,
  isScheduledForToday,
  isTaskDone,
  isTodayTaskCarriedOver,
  moveTasksToToday,
  renameTaskGroup,
  toggleTaskComplete,
  updateTask,
} from "@/lib/db";
import { getTodayDateString } from "@/lib/date-utils";
import type { Task, TaskScope } from "@/types/task";
import { getGroupTheme } from "@/lib/group-theme";
import { TaskCard } from "@/components/TaskCard";
import { TaskFormModal } from "@/components/TaskFormModal";

export function DashboardPage() {
  const [quickTitle, setQuickTitle] = useState("");
  const [quickScope, setQuickScope] = useState<TaskScope>("today");
  const [quickGroup, setQuickGroup] = useState("");
  const [quickScheduledDate, setQuickScheduledDate] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? [];

  const dailyTasks = useMemo(
    () => tasks.filter((t) => getTaskScope(t) === "daily"),
    [tasks]
  );

  // Separate carried-over unfinished tasks from actual today tasks
  // Includes both "today" tasks and "list" tasks scheduled for today (single source of truth!)
  const carriedOverTasks = useMemo(
    () => tasks.filter((t) => isTodayTaskCarriedOver(t)),
    [tasks]
  );

  const todayTasks = useMemo(
    () => tasks.filter((t) => isScheduledForToday(t)),
    [tasks]
  );

  const listTasks = useMemo(
    () => tasks.filter((t) => getTaskScope(t) === "list"),
    [tasks]
  );

  const groupedLists = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of listTasks) {
      const key = t.group?.trim() || t.category || "General";
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [listTasks]);

  const dailyDone = dailyTasks.filter((t) => isTaskDone(t)).length;
  const todayDone = todayTasks.filter((t) => isTaskDone(t)).length;
  const focusTotal = dailyTasks.length + todayTasks.length;
  const focusDone = dailyDone + todayDone;
  const focusPct = focusTotal > 0 ? Math.round((focusDone / focusTotal) * 100) : 0;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const resolvedGroup =
      quickScope === "daily"
        ? "Daily"
        : quickScope === "today"
        ? "Today"
        : quickGroup.trim() || "General";
    await createTask({
      title,
      description: null,
      priority: "none",
      category: resolvedGroup,
      group: resolvedGroup,
      scope: quickScope,
      scheduledDate:
        quickScope === "today"
          ? getTodayDateString()
          : quickScope === "list"
          ? quickScheduledDate || null
          : null,
      dueDate: null,
      dueTime: null,
      reminderAt: null,
      source: "manual",
      sourceExcerpt: null,
    });
    setQuickTitle("");
  };

  const handleDeleteGroup = async (groupName: string, items: Task[]) => {
    if (!window.confirm(`Delete all ${items.length} task(s) in "${groupName}"?`)) {
      return;
    }
    await db.tasks.bulkDelete(items.map((i) => i.id));
  };

  const handleClearCompleted = async (items: Task[], label: string) => {
    // Only delete standalone tasks in this list; for Today view, unlink completed mirrored list tasks instead of deleting them from their list!
    const completed = items.filter((t) => isTaskDone(t));
    if (completed.length === 0) return;

    if (label === "Today") {
      const standaloneIds = completed
        .filter((t) => getTaskScope(t) === "today")
        .map((t) => t.id);
      const mirroredIds = completed
        .filter((t) => getTaskScope(t) === "list")
        .map((t) => t.id);
      if (
        !window.confirm(
          mirroredIds.length > 0
            ? `Clear ${completed.length} completed item(s) from Today? (List items stay saved as completed in their lists.)`
            : `Clear ${standaloneIds.length} completed task(s) from "Today"?`
        )
      ) {
        return;
      }
      if (standaloneIds.length > 0) await clearCompletedInTasks(standaloneIds);
      if (mirroredIds.length > 0) {
        await db.transaction("rw", db.tasks, async () => {
          for (const id of mirroredIds) {
            await db.tasks.update(id, { scheduledDate: null });
          }
        });
      }
      return;
    }

    const completedIds = completed.map((t) => t.id);
    if (!window.confirm(`Clear ${completedIds.length} completed task(s) from "${label}"?`)) {
      return;
    }
    await clearCompletedInTasks(completedIds);
  };

  const commitRenameGroup = async (oldGroup: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === oldGroup) {
      setRenamingGroup(null);
      setRenameValue("");
      return;
    }
    const existingNames = groupedLists.map(([name]) => name.toLowerCase());
    if (existingNames.includes(trimmed.toLowerCase())) {
      const mergeOk = window.confirm(
        `A list named "${trimmed}" already exists. Merge "${oldGroup}" into it?`
      );
      if (!mergeOk) return;
    }
    await renameTaskGroup(oldGroup, trimmed);
    setRenamingGroup(null);
    setRenameValue("");
  };

  return (
    <div className="space-y-6">
      {/* Compact Vibrant Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-5 sm:p-6 text-white shadow-lg shadow-indigo-500/20">
        <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-10 left-1/3 h-32 w-32 rounded-full bg-sky-300/20 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Focus Board</h1>
            <p className="mt-0.5 text-sm text-indigo-100">
              {focusTotal > 0
                ? `${focusDone} of ${focusTotal} done for today (${focusPct}%)`
                : "Keep it simple — Daily habits, Today tasks, and Lists."}
            </p>
            {focusTotal > 0 && (
              <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all duration-300"
                  style={{ width: `${focusPct}%` }}
                />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Link
              to="/capture"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              Scan Image
            </Link>
            <button
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/25 transition-colors"
            >
              <Plus className="h-4 w-4" />
              New
            </button>
          </div>
        </div>
      </div>

      {/* Carried-over unfinished tasks from previous day */}
      {carriedOverTasks.length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 dark:border-rose-900/70 dark:bg-rose-950/35">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h2 className="text-sm font-bold text-rose-800 dark:text-rose-200">
                From Earlier ({carriedOverTasks.length})
              </h2>
              <p className="text-xs text-rose-700/80 dark:text-rose-300/80">
                Unfinished &ldquo;Today&rdquo; tasks from a previous day.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void moveTasksToToday(carriedOverTasks.map((t) => t.id))}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <ArrowRight className="h-3 w-3" />
                Move all to Today
              </button>
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      `Clear ${carriedOverTasks.length} unfinished task(s) from earlier?`
                    )
                  ) {
                    void db.tasks.bulkDelete(carriedOverTasks.map((t) => t.id));
                  }
                }}
                className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="divide-y divide-rose-100 dark:divide-rose-900/40">
            {carriedOverTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                compact
                onToggle={(t) => void toggleTaskComplete(t)}
                onEdit={(t) => {
                  setEditingTask(t);
                  setModalOpen(true);
                }}
                onDelete={(id) => void deleteTask(id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Quick Add with Daily / Today / List toggle */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-xs backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 space-y-2.5"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "daily", label: "Daily", icon: Repeat },
              { id: "today", label: "Today", icon: Sun },
              { id: "list", label: "List", icon: FolderKanban },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = quickScope === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setQuickScope(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  active
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            );
          })}
          {quickScope === "list" && (
            <>
              <input
                type="text"
                value={quickGroup}
                onChange={(e) => setQuickGroup(e.target.value)}
                placeholder="List name (e.g. ML Projects)"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() =>
                  setQuickScheduledDate(
                    quickScheduledDate === getTodayDateString() ? "" : getTodayDateString()
                  )
                }
                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  quickScheduledDate === getTodayDateString()
                    ? "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                Today
              </button>
              <input
                type="date"
                value={quickScheduledDate}
                onChange={(e) => setQuickScheduledDate(e.target.value)}
                aria-label="Schedule date"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-950"
              />
            </>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={
              quickScope === "daily"
                ? "Add a daily repeating habit..."
                : quickScope === "today"
                ? "Add a task for today..."
                : "Add an item to your list..."
            }
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
          >
            Add
          </button>
        </div>
      </form>

      {/* Primary Two-Column Focus: Daily + Today */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Daily Routine */}
        <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 via-white to-white p-4 shadow-sm dark:border-indigo-900/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900">
          <div className="pb-3 mb-1.5 border-b border-indigo-100 dark:border-indigo-900/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
                  Daily
                </h2>
                <span className="text-[11px] text-indigo-600/80 dark:text-indigo-300/70">
                  repeats every day
                </span>
              </div>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
                {dailyDone}/{dailyTasks.length}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950/70">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{
                  width: `${dailyTasks.length ? Math.round((dailyDone / dailyTasks.length) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
          {dailyTasks.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              No daily habits yet. Add recurring tasks like DSA, reading, or workout.
            </p>
          ) : (
            <div className="divide-y divide-indigo-100/60 dark:divide-slate-800/50">
              {dailyTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  compact
                  onToggle={(t) => void toggleTaskComplete(t)}
                  onEdit={(t) => {
                    setEditingTask(t);
                    setModalOpen(true);
                  }}
                  onDelete={(id) => void deleteTask(id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Today Only */}
        <section className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-white p-4 shadow-sm dark:border-amber-900/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900">
          <div className="pb-3 mb-1.5 border-b border-amber-100 dark:border-amber-900/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sun className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                  Today
                </h2>
                <span className="text-[11px] text-amber-700/80 dark:text-amber-300/70">
                  only for today
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {todayDone > 0 && (
                  <button
                    onClick={() => void handleClearCompleted(todayTasks, "Today")}
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-950"
                  >
                    Clear done
                  </button>
                )}
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                  {todayDone}/{todayTasks.length}
                </span>
              </div>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-100 dark:bg-amber-950/70">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                style={{
                  width: `${todayTasks.length ? Math.round((todayDone / todayTasks.length) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
          {todayTasks.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Nothing pinned for today. Add quick one-off tasks above.
            </p>
          ) : (
            <div className="divide-y divide-amber-100/60 dark:divide-slate-800/50">
              {todayTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  compact
                  listBadge={
                    getTaskScope(task) === "list"
                      ? task.group?.trim() || task.category || "List"
                      : undefined
                  }
                  onToggle={(t) => void toggleTaskComplete(t)}
                  onEdit={(t) => {
                    setEditingTask(t);
                    setModalOpen(true);
                  }}
                  onDelete={(id) => void deleteTask(id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Separate Grouped Lists */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Lists ({groupedLists.length})
            </h2>
          </div>
          <Link
            to="/capture"
            className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
          >
            + Scan new list
          </Link>
        </div>

        {groupedLists.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-7 text-center text-sm text-slate-500 dark:text-slate-400">
            Separate project/topic lists (like <span className="font-medium">ML Projects</span> or{" "}
            <span className="font-medium">Priority Matrix</span>) will appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupedLists.map(([groupName, items], idx) => {
              const doneCount = items.filter((i) => isTaskDone(i)).length;
              const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
              const theme = getGroupTheme(groupName, idx);
              const isRenaming = renamingGroup === groupName;

              return (
                <div
                  key={groupName}
                  className={`rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all ${theme.card}`}
                >
                  <div className={`pb-3 mb-1.5 border-b ${theme.headerBorder}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.dot}`} />
                        {isRenaming ? (
                          <div className="flex flex-1 items-center gap-1 min-w-0">
                            <input
                              type="text"
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void commitRenameGroup(groupName);
                                if (e.key === "Escape") setRenamingGroup(null);
                              }}
                              className="flex-1 min-w-0 rounded-md border border-indigo-400 bg-white px-2 py-0.5 text-sm font-bold outline-none dark:bg-slate-950"
                            />
                            <button
                              onClick={() => void commitRenameGroup(groupName)}
                              aria-label="Save list name"
                              className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setRenamingGroup(null)}
                              aria-label="Cancel rename"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <h3 className={`text-sm font-bold truncate ${theme.title}`}>
                            {groupName}
                          </h3>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {doneCount > 0 && (
                          <button
                            onClick={() => void handleClearCompleted(items, groupName)}
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-white/80 hover:text-slate-800 dark:hover:bg-slate-800"
                          >
                            Clear done
                          </button>
                        )}
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badge}`}>
                          {doneCount}/{items.length}
                        </span>
                        {!isRenaming && (
                          <button
                            onClick={() => {
                              setRenamingGroup(groupName);
                              setRenameValue(groupName);
                            }}
                            aria-label={`Rename list ${groupName}`}
                            className="rounded p-1 text-slate-400/70 hover:bg-white/70 hover:text-slate-700 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => void handleDeleteGroup(groupName, items)}
                          aria-label={`Delete list ${groupName}`}
                          className="rounded p-1 text-slate-400/70 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className={`mt-2.5 h-1.5 w-full overflow-hidden rounded-full ${theme.progressTrack}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${theme.progress}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100/80 dark:divide-slate-800/50">
                    {items.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        compact
                        showSchedulePill
                        onToggle={(t) => void toggleTaskComplete(t)}
                        onEdit={(t) => {
                          setEditingTask(t);
                          setModalOpen(true);
                        }}
                        onDelete={(id) => void deleteTask(id)}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <TaskFormModal
        open={modalOpen}
        initialTask={editingTask}
        onClose={() => setModalOpen(false)}
        onSave={async (data) => {
          if (editingTask) {
            await updateTask(editingTask.id, {
              ...data,
              reminderNotified: false,
            });
          } else {
            await createTask({
              ...data,
              source: "manual",
              sourceExcerpt: null,
            });
          }
        }}
      />
    </div>
  );
}
