import Dexie, { type Table } from "dexie";
import { z } from "zod";
import type { AppSettings, Task, TaskScope } from "@/types/task";
import {
  DEFAULT_COLLECTION_CATEGORIES,
  getSafeExternalUrl,
  type CollectionCategory,
  type CollectionItem,
} from "@/types/collection";
import { getTodayDateString, getYesterdayDateString } from "@/lib/date-utils";

class AITodoDatabase extends Dexie {
  tasks!: Table<Task, string>;
  settings!: Table<AppSettings, string>;
  collections!: Table<CollectionItem, string>;
  collectionCategories!: Table<CollectionCategory, string>;

  constructor() {
    super("aitodo_local_db");
    this.version(1).stores({
      tasks: "id, status, priority, category, dueDate, reminderAt, createdAt, completedAt",
      settings: "id",
    });
    this.version(2).stores({
      tasks: "id, status, priority, category, group, dueDate, reminderAt, createdAt, completedAt",
      settings: "id",
    });
    this.version(3).stores({
      tasks: "id, status, priority, category, group, scope, dueDate, reminderAt, createdAt, completedAt",
      settings: "id",
    });
    this.version(4).stores({
      tasks: "id, status, priority, category, group, scope, dueDate, reminderAt, createdAt, completedAt",
      settings: "id",
      collections: "id, categoryId, status, title, createdAt, updatedAt",
      collectionCategories: "id, name, createdAt",
    });
  }
}

export const db = new AITodoDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  id: "default",
  notificationsEnabled: false,
  defaultCategory: "Personal",
  theme: "system",
};

const ImportTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable().default(null),
  status: z.enum(["pending", "completed"]).default("pending"),
  priority: z.enum(["none", "low", "medium", "high"]).default("none"),
  category: z.string().default("General"),
  group: z.string().nullable().default(null),
  scope: z.enum(["daily", "today", "list"]).optional(),
  lastCompletedDate: z.string().nullable().optional(),
  streak: z.number().int().min(0).optional(),
  scheduledDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().default(null),
  dueTime: z.string().nullable().default(null),
  reminderAt: z.string().nullable().default(null),
  reminderNotified: z.boolean().default(false),
  source: z.enum(["manual", "ai_image"]).default("manual"),
  sourceExcerpt: z.string().nullable().default(null),
  createdAt: z.string().min(1),
  completedAt: z.string().nullable().default(null),
});

const ImportCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string().min(1),
});

const ImportCollectionItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z
    .string()
    .nullable()
    .default(null)
    .transform((val) => (val ? getSafeExternalUrl(val) : null)),
  description: z.string().nullable().default(null),
  imageDataUrl: z
    .string()
    .nullable()
    .default(null)
    .transform((val) => (val && val.startsWith("data:image/") ? val : null)),
  categoryId: z.string().min(1),
  tags: z.array(z.string()).default([]),
  status: z.enum(["not_started", "in_progress", "completed"]).default("not_started"),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const ImportBackupSchema = z.object({
  tasks: z.array(ImportTaskSchema),
  settings: z
    .object({
      notificationsEnabled: z.boolean().optional(),
      defaultCategory: z.string().optional(),
      theme: z.enum(["light", "dark", "system"]).optional(),
    })
    .optional(),
  collectionCategories: z.array(ImportCategorySchema).optional(),
  collections: z.array(ImportCollectionItemSchema).optional(),
});

export function getTaskScope(task: Task): TaskScope {
  if (task.scope === "daily" || task.scope === "today" || task.scope === "list") {
    return task.scope;
  }
  return "list";
}

export function isTaskDone(task: Task, today = getTodayDateString()): boolean {
  if (getTaskScope(task) === "daily") {
    return task.lastCompletedDate === today;
  }
  return task.status === "completed";
}

export function getEffectiveStreak(task: Task): number {
  if (getTaskScope(task) !== "daily") return 0;
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();
  if (task.lastCompletedDate === today || task.lastCompletedDate === yesterday) {
    return task.streak ?? (task.lastCompletedDate === today ? 1 : 0);
  }
  return 0;
}

export function isTodayTaskCarriedOver(task: Task, today = getTodayDateString()): boolean {
  const scope = getTaskScope(task);
  if (scope !== "today" && scope !== "list") return false;
  if (task.status === "completed") return false;
  if (!task.scheduledDate) return false;
  return task.scheduledDate < today;
}

export function isTodayTaskStaleCompleted(task: Task, today = getTodayDateString()): boolean {
  if (getTaskScope(task) !== "today") return false;
  if (task.status !== "completed") return false;
  if (!task.scheduledDate) return false;
  return task.scheduledDate < today;
}

export function isScheduledForToday(task: Task, today = getTodayDateString()): boolean {
  const scope = getTaskScope(task);
  if (scope === "today") {
    return !isTodayTaskCarriedOver(task, today) && !isTodayTaskStaleCompleted(task, today);
  }
  if (scope === "list") {
    return task.scheduledDate === today;
  }
  return false;
}

export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get("default");
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<AppSettings, "id">>): Promise<void> {
  const current = await getSettings();
  await db.settings.put({ ...current, ...patch, id: "default" });
}

export async function createTask(
  input: Omit<Task, "id" | "createdAt" | "completedAt" | "reminderNotified" | "status">
): Promise<Task> {
  const scope: TaskScope = input.scope ?? "list";
  const task: Task = {
    ...input,
    scope,
    scheduledDate:
      scope === "today"
        ? getTodayDateString()
        : scope === "list"
        ? input.scheduledDate ?? null
        : null,
    lastCompletedDate: null,
    streak: 0,
    id: crypto.randomUUID(),
    status: "pending",
    reminderNotified: false,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
  await db.tasks.add(task);
  return task;
}

export async function createTasksBulk(
  inputs: Array<Omit<Task, "id" | "createdAt" | "completedAt" | "reminderNotified" | "status">>
): Promise<Task[]> {
  const now = new Date().toISOString();
  const today = getTodayDateString();
  const tasks: Task[] = inputs.map((input) => {
    const scope: TaskScope = input.scope ?? "list";
    return {
      ...input,
      scope,
      scheduledDate:
        scope === "today"
          ? today
          : scope === "list"
          ? input.scheduledDate ?? null
          : null,
      lastCompletedDate: null,
      streak: 0,
      id: crypto.randomUUID(),
      status: "pending",
      reminderNotified: false,
      createdAt: now,
      completedAt: null,
    };
  });
  await db.tasks.bulkAdd(tasks);
  return tasks;
}

export async function updateTask(
  id: string,
  patch: Partial<Omit<Task, "id" | "createdAt">>
): Promise<void> {
  await db.transaction("rw", db.tasks, async () => {
    const existing = await db.tasks.get(id);
    if (!existing) return;

    const nextPatch: Partial<Omit<Task, "id" | "createdAt">> = { ...patch };
    if (patch.scope !== undefined) {
      const prevScope = getTaskScope(existing);
      if (patch.scope === "today" && prevScope !== "today") {
        nextPatch.scheduledDate = getTodayDateString();
      } else if (patch.scope === "daily") {
        nextPatch.scheduledDate = null;
      } else if (patch.scope === "list" && patch.scheduledDate === undefined && prevScope === "today") {
        nextPatch.scheduledDate = null;
      }
      if (patch.scope !== "daily" && prevScope === "daily") {
        nextPatch.lastCompletedDate = null;
        nextPatch.streak = 0;
      }
    }
    await db.tasks.update(id, nextPatch);
  });
}

export async function scheduleTaskForDate(
  id: string,
  scheduledDate: string | null
): Promise<void> {
  await db.tasks.update(id, { scheduledDate });
}

export async function toggleTaskComplete(task: Task): Promise<void> {
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();

  await db.transaction("rw", db.tasks, async () => {
    const fresh = await db.tasks.get(task.id);
    if (!fresh) return;

    if (getTaskScope(fresh) === "daily") {
      const doneToday = fresh.lastCompletedDate === today;
      if (doneToday) {
        const currentStreak = Math.max(0, fresh.streak ?? 1);
        const nextStreak = Math.max(0, currentStreak - 1);
        await db.tasks.update(fresh.id, {
          lastCompletedDate: nextStreak > 0 ? yesterday : null,
          streak: nextStreak,
          status: "pending",
          completedAt: null,
        });
      } else {
        const continued = fresh.lastCompletedDate === yesterday;
        const nextStreak = continued ? Math.max(1, (fresh.streak ?? 0) + 1) : 1;
        await db.tasks.update(fresh.id, {
          lastCompletedDate: today,
          streak: nextStreak,
          status: "completed",
          completedAt: new Date().toISOString(),
        });
      }
      return;
    }

    const nextCompleted = fresh.status !== "completed";
    await db.tasks.update(fresh.id, {
      status: nextCompleted ? "completed" : "pending",
      completedAt: nextCompleted ? new Date().toISOString() : null,
    });
  });
}

export async function moveTasksToToday(taskIds: string[]): Promise<void> {
  if (taskIds.length === 0) return;
  const today = getTodayDateString();
  await db.transaction("rw", db.tasks, async () => {
    for (const id of taskIds) {
      const existing = await db.tasks.get(id);
      if (!existing) continue;
      if (getTaskScope(existing) === "list") {
        // Keep the task inside its original List, just schedule it for today
        await db.tasks.update(id, { scheduledDate: today });
      } else {
        await db.tasks.update(id, { scheduledDate: today, scope: "today", group: "Today" });
      }
    }
  });
}

export async function renameTaskGroup(oldGroup: string, newGroup: string): Promise<void> {
  const trimmed = newGroup.trim();
  if (!trimmed || trimmed === oldGroup) return;
  await db.transaction("rw", db.tasks, async () => {
    const items = await db.tasks.toArray();
    const targets = items.filter(
      (t) => getTaskScope(t) === "list" && (t.group?.trim() || t.category || "General") === oldGroup
    );
    for (const t of targets) {
      // Preserve original category; only update group heading
      await db.tasks.update(t.id, { group: trimmed });
    }
  });
}

export async function clearCompletedInTasks(taskIds: string[]): Promise<number> {
  if (taskIds.length === 0) return 0;
  await db.tasks.bulkDelete(taskIds);
  return taskIds.length;
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.delete(id);
}

// ============================================================
// My Collection — Local IndexedDB Storage (Zero AI, Zero Cloud)
// ============================================================

export async function ensureDefaultCollectionCategories(): Promise<CollectionCategory[]> {
  const count = await db.collectionCategories.count();
  if (count > 0) {
    return db.collectionCategories.orderBy("createdAt").toArray();
  }
  const now = new Date().toISOString();
  const defaults: CollectionCategory[] = DEFAULT_COLLECTION_CATEGORIES.map((name, idx) => ({
    id: crypto.randomUUID(),
    name,
    createdAt: new Date(Date.parse(now) + idx).toISOString(),
  }));
  await db.collectionCategories.bulkAdd(defaults);
  return defaults;
}

export async function createCollectionCategory(rawName: string): Promise<CollectionCategory> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("Category name cannot be empty.");
  }
  const existing = await db.collectionCategories.toArray();
  const duplicate = existing.some(
    (c) => c.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${name}" already exists.`);
  }
  const category: CollectionCategory = {
    id: crypto.randomUUID(),
    name,
    createdAt: new Date().toISOString(),
  };
  await db.collectionCategories.add(category);
  return category;
}

export async function renameCollectionCategory(id: string, rawName: string): Promise<void> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("Category name cannot be empty.");
  }
  const existing = await db.collectionCategories.toArray();
  const duplicate = existing.some(
    (c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${name}" already exists.`);
  }
  await db.collectionCategories.update(id, { name });
}

export async function deleteCollectionCategory(
  id: string,
  moveToCategoryId: string | null
): Promise<void> {
  await db.transaction("rw", db.collectionCategories, db.collections, async () => {
    const allCats = await db.collectionCategories.toArray();
    if (allCats.length <= 1) {
      throw new Error("At least one category must remain.");
    }
    const itemsInCategory = await db.collections.where("categoryId").equals(id).toArray();
    if (itemsInCategory.length > 0) {
      if (moveToCategoryId) {
        if (moveToCategoryId === id || !allCats.some((c) => c.id === moveToCategoryId)) {
          throw new Error("Selected target category does not exist.");
        }
        const now = new Date().toISOString();
        await db.collections.bulkPut(
          itemsInCategory.map((item) => ({
            ...item,
            categoryId: moveToCategoryId,
            updatedAt: now,
          }))
        );
      } else {
        await db.collections.bulkDelete(itemsInCategory.map((item) => item.id));
      }
    }
    await db.collectionCategories.delete(id);
  });
}

export async function createCollectionItem(
  input: Omit<CollectionItem, "id" | "createdAt" | "updatedAt">
): Promise<CollectionItem> {
  const now = new Date().toISOString();
  const item: CollectionItem = {
    ...input,
    url: input.url ? getSafeExternalUrl(input.url) : null,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  await db.collections.add(item);
  return item;
}

export async function updateCollectionItem(
  id: string,
  patch: Partial<Omit<CollectionItem, "id" | "createdAt">>
): Promise<void> {
  const nextPatch = { ...patch };
  if (patch.url !== undefined) {
    nextPatch.url = patch.url ? getSafeExternalUrl(patch.url) : null;
  }
  await db.collections.update(id, {
    ...nextPatch,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCollectionItem(id: string): Promise<void> {
  await db.collections.delete(id);
}

export async function exportAllData(): Promise<string> {
  const tasks = await db.tasks.toArray();
  const settings = await getSettings();
  const collectionCategories = await db.collectionCategories.toArray();
  const collections = await db.collections.toArray();
  return JSON.stringify(
    {
      version: 3,
      exportedAt: new Date().toISOString(),
      tasks,
      settings,
      collectionCategories,
      collections,
    },
    null,
    2
  );
}

export async function importAllData(
  jsonText: string
): Promise<{ tasksCount: number; collectionCount: number }> {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error("Invalid JSON backup file.");
  }

  const parsed = ImportBackupSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      `Invalid backup format${issue ? `: ${issue.path.join(".")} (${issue.message})` : "."}`
    );
  }

  const { tasks, settings, collectionCategories, collections } = parsed.data;
  const hasCollectionsData =
    Array.isArray(collectionCategories) && Array.isArray(collections);

  let validCollectionCount = 0;

  await db.transaction(
    "rw",
    db.tasks,
    db.settings,
    db.collectionCategories,
    db.collections,
    async () => {
      await db.tasks.clear();
      if (tasks.length > 0) {
        await db.tasks.bulkPut(tasks);
      }
      if (settings) {
        await db.settings.put({ ...DEFAULT_SETTINGS, ...settings, id: "default" });
      }
      if (hasCollectionsData && collectionCategories && collections) {
        await db.collectionCategories.clear();
        if (collectionCategories.length > 0) {
          await db.collectionCategories.bulkPut(collectionCategories);
        }
        const validCatIds = new Set(collectionCategories.map((c) => c.id));
        const fallbackCatId = collectionCategories[0]?.id;
        const sanitizedItems = collections
          .map((item) => {
            if (validCatIds.has(item.categoryId)) return item;
            if (!fallbackCatId) return null;
            return { ...item, categoryId: fallbackCatId };
          })
          .filter((item): item is CollectionItem => item !== null);
        await db.collections.clear();
        if (sanitizedItems.length > 0) {
          await db.collections.bulkPut(sanitizedItems);
        }
        validCollectionCount = sanitizedItems.length;
      }
    }
  );

  return {
    tasksCount: tasks.length,
    collectionCount: validCollectionCount,
  };
}
