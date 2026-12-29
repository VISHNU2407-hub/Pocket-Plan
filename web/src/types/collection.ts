export type CollectionStatus = "not_started" | "in_progress" | "completed";

export interface CollectionCategory {
  id: string;
  name: string;
  createdAt: string; // ISO string
}

export interface CollectionItem {
  id: string;
  title: string;
  url: string | null;
  description: string | null;
  imageDataUrl: string | null; // Persistent compressed data URL stored in IndexedDB
  categoryId: string;
  tags: string[];
  status: CollectionStatus;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export const COLLECTION_STATUS_LABELS: Record<CollectionStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
};

export const DEFAULT_COLLECTION_CATEGORIES = [
  "Articles & Links",
  "YouTube Videos",
  "Instagram Reels",
  "Screenshots",
  "Notes",
  "Learning",
] as const;

export function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  // Explicitly reject dangerous schemes before normalizing
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(normalizeHttpUrl(trimmed));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host.includes(".");
  } catch {
    return false;
  }
}

export function getSafeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function getUrlHostname(raw: string | null): string | null {
  const safe = getSafeExternalUrl(raw);
  if (!safe) return null;
  try {
    return new URL(safe).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function getUrlPlatform(raw: string | null): { label: string; style: string } | null {
  const host = getUrlHostname(raw)?.toLowerCase();
  if (!host) return null;
  if (host.includes("youtube.com") || host.includes("youtu.be")) {
    return {
      label: "YouTube",
      style: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    };
  }
  if (host.includes("instagram.com")) {
    return {
      label: "Instagram",
      style: "bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300",
    };
  }
  if (host.includes("github.com")) {
    return {
      label: "GitHub",
      style: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
    };
  }
  return {
    label: host,
    style: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  };
}
