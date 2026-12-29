export type TaskStatus = "pending" | "completed";
export type TaskPriority = "none" | "low" | "medium" | "high";
export type TaskSource = "manual" | "ai_image";
export type TaskScope = "daily" | "today" | "list";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  group: string | null; // heading for "list" scope (e.g. "ML Projects")
  scope?: TaskScope; // "daily" (repeats every day), "today" (only today), "list" (grouped collection)
  lastCompletedDate?: string | null; // YYYY-MM-DD — used for "daily" auto-reset
  streak?: number; // consecutive days completed for "daily" tasks
  scheduledDate?: string | null; // YYYY-MM-DD — used for "today" tasks
  dueDate: string | null; // YYYY-MM-DD (optional)
  dueTime: string | null; // HH:mm (optional)
  reminderAt: string | null; // ISO string
  reminderNotified: boolean;
  source: TaskSource;
  sourceExcerpt: string | null;
  createdAt: string; // ISO string
  completedAt: string | null; // ISO string
}

export interface AppSettings {
  id: string; // always "default"
  notificationsEnabled: boolean;
  defaultCategory: string;
  theme: "light" | "dark" | "system";
}

export interface ExtractedTaskDraft {
  id: string;
  selected: boolean;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  category: string;
  group: string;
  scope: TaskScope;
  sourceExcerpt: string | null;
  uncertaintyNote: string | null;
}

export const DEFAULT_CATEGORIES = [
  "Personal",
  "Work",
  "Study",
  "Errands",
  "Health",
  "Finance",
  "General",
] as const;

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  none: "None",
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const SCOPE_LABELS: Record<TaskScope, string> = {
  daily: "Daily",
  today: "Today",
  list: "List",
};
