import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search, Trash2 } from "lucide-react";
import {
  createTask,
  db,
  deleteTask,
  getTaskScope,
  isScheduledForToday,
  isTaskDone,
  toggleTaskComplete,
  updateTask,
} from "@/lib/db";
import type { Task } from "@/types/task";
import { getGroupTheme } from "@/lib/group-theme";
import { TaskCard } from "@/components/TaskCard";
import { TaskFormModal } from "@/components/TaskFormModal";

type FilterTab = "all" | "daily" | "today" | "list" | "done";

export function TasksPage() {
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? [];

  const filtered = useMemo(() => {
    return tasks
      .filter((t) => {
        const scope = getTaskScope(t);
        const done = isTaskDone(t);
        if (tab === "daily") return scope === "daily";
        if (tab === "today") return isScheduledForToday(t);
        if (tab === "list") return scope === "list";
        if (tab === "done") return done;
        return true;
      })
      .filter((t) => {
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            t.title.toLowerCase().includes(q) ||
            (t.group ?? "").toLowerCase().includes(q) ||
            (t.description ?? "").toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aDone = isTaskDone(a);
        const bDone = isTaskDone(b);
        if (aDone !== bDone) return aDone ? 1 : -1;
        return a.createdAt.localeCompare(b.createdAt);
      });
  }, [tasks, tab, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filtered) {
      const scope = getTaskScope(t);
      const key =
        tab === "today"
          ? "Today"
          : scope === "daily"
          ? "Daily"
          : scope === "today"
          ? "Today"
          : t.group?.trim() || t.category || "General";
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleDeleteGroup = async (groupName: string, items: Task[]) => {
    const label = search.trim() ? `these ${items.length} shown task(s)` : `all ${items.length} task(s)`;
    if (!window.confirm(`Delete ${label} in "${groupName}"?`)) {
      return;
    }
    await db.tasks.bulkDelete(items.map((i) => i.id));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">All Tasks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {tasks.filter((t) => !isTaskDone(t)).length} pending ·{" "}
            {tasks.filter((t) => isTaskDone(t)).length} done
          </p>
        </div>
        <button
          onClick={() => {
            setEditingTask(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          New Task
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white/80 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: "all", label: "All" },
              { id: "daily", label: "Daily" },
              { id: "today", label: "Today" },
              { id: "list", label: "Lists" },
              { id: "done", label: "Done" },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks or lists..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-4 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Grouped Cards */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No tasks in this view.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {grouped.map(([groupName, items], idx) => {
            const doneCount = items.filter((i) => isTaskDone(i)).length;
            const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
            const theme = getGroupTheme(groupName, idx);
            return (
              <div
                key={groupName}
                className={`flex flex-col rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all ${theme.card}`}
              >
                <div className={`pb-3 mb-1.5 border-b ${theme.headerBorder}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.dot}`} />
                      <h2 className={`text-sm font-bold truncate ${theme.title}`}>
                        {groupName}
                      </h2>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badge}`}>
                        {doneCount}/{items.length}
                      </span>
                      <button
                        onClick={() => void handleDeleteGroup(groupName, items)}
                        aria-label={`Delete group ${groupName}`}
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
                      showScopeTag
                      showSchedulePill={tab !== "today"}
                      listBadge={
                        tab === "today" && getTaskScope(task) === "list"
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
              </div>
            );
          })}
        </div>
      )}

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
