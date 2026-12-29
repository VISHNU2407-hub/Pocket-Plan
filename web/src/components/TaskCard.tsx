import { Calendar, Check, Flame, Pencil, Repeat, Trash2 } from "lucide-react";
import type { Task, TaskPriority } from "@/types/task";
import { getEffectiveStreak, getTaskScope, isTaskDone } from "@/lib/db";
import { formatDueDate, getTodayDateString } from "@/lib/date-utils";

const CHECKBOX_RING: Record<TaskPriority, string> = {
  none: "border-slate-300 hover:border-slate-500 dark:border-slate-600",
  low: "border-sky-400 hover:border-sky-600 dark:border-sky-500",
  medium: "border-amber-400 hover:border-amber-600 dark:border-amber-500",
  high: "border-rose-400 hover:border-rose-600 dark:border-rose-500",
};

interface TaskCardProps {
  task: Task;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  compact?: boolean;
  showScopeTag?: boolean;
  listBadge?: string; // shown inside Today view for mirrored list tasks
  showSchedulePill?: boolean; // shown inside List cards
}

export function TaskCard({
  task,
  onToggle,
  onEdit,
  onDelete,
  compact = false,
  showScopeTag = false,
  listBadge,
  showSchedulePill = false,
}: TaskCardProps) {
  const completed = isTaskDone(task);
  const scope = getTaskScope(task);
  const streak = getEffectiveStreak(task);
  const today = getTodayDateString();
  const isScheduledToday = scope === "list" && task.scheduledDate === today;
  const scheduleLabel =
    showSchedulePill && scope === "list" && task.scheduledDate
      ? formatDueDate(task.scheduledDate, null)
      : null;

  return (
    <div
      className={`group flex items-center gap-3 transition-colors ${
        compact
          ? "rounded-lg px-2 py-2 hover:bg-white/70 dark:hover:bg-slate-800/60"
          : "rounded-xl border border-slate-200/80 bg-white/90 px-4 py-3 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
      }`}
    >
      <button
        onClick={() => onToggle(task)}
        aria-label={completed ? "Mark incomplete" : "Mark complete"}
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border-2 transition-colors ${
          completed
            ? "border-indigo-600 bg-indigo-600 text-white"
            : CHECKBOX_RING[task.priority]
        }`}
      >
        {completed && <Check className="h-3 w-3" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
        <p
          onClick={() => onToggle(task)}
          className={`text-sm leading-snug cursor-pointer select-none truncate ${
            completed
              ? "line-through text-slate-400 dark:text-slate-500"
              : "text-slate-800 dark:text-slate-100"
          }`}
        >
          {task.title}
        </p>

        <div className="flex shrink-0 items-center gap-1.5">
          {listBadge && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {listBadge}
            </span>
          )}
          {scheduleLabel && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isScheduledToday
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Calendar className="h-2.5 w-2.5" />
              {scheduleLabel}
            </span>
          )}
          {scope === "daily" && streak > 0 && (
            <span
              title={`${streak}-day streak`}
              className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-orange-600 dark:bg-orange-950/60 dark:text-orange-300"
            >
              <Flame className="h-2.5 w-2.5" />
              {streak}d
            </span>
          )}
          {showScopeTag && scope === "daily" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Repeat className="h-2.5 w-2.5" />
              {completed ? "Done today" : "Daily"}
            </span>
          )}
          <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onEdit(task)}
              aria-label="Edit task"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onDelete(task.id)}
              aria-label="Delete task"
              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
