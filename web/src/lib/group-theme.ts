export interface GroupTheme {
  card: string;
  headerBorder: string;
  badge: string;
  dot: string;
  progress: string;
  progressTrack: string;
  title: string;
}

const THEMES: Record<string, GroupTheme> = {
  rose: {
    card: "border-rose-200/80 bg-gradient-to-br from-rose-50/90 via-white to-white dark:border-rose-900/60 dark:from-rose-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-rose-100 dark:border-rose-900/40",
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300",
    dot: "bg-rose-500",
    progress: "bg-rose-500",
    progressTrack: "bg-rose-100 dark:bg-rose-950/70",
    title: "text-rose-950 dark:text-rose-100",
  },
  amber: {
    card: "border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-white to-white dark:border-amber-900/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-amber-100 dark:border-amber-900/40",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300",
    dot: "bg-amber-500",
    progress: "bg-amber-500",
    progressTrack: "bg-amber-100 dark:bg-amber-950/70",
    title: "text-amber-950 dark:text-amber-100",
  },
  sky: {
    card: "border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white to-white dark:border-sky-900/60 dark:from-sky-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-sky-100 dark:border-sky-900/40",
    badge: "bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300",
    dot: "bg-sky-500",
    progress: "bg-sky-500",
    progressTrack: "bg-sky-100 dark:bg-sky-950/70",
    title: "text-sky-950 dark:text-sky-100",
  },
  emerald: {
    card: "border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-white dark:border-emerald-900/60 dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-emerald-100 dark:border-emerald-900/40",
    badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300",
    dot: "bg-emerald-500",
    progress: "bg-emerald-500",
    progressTrack: "bg-emerald-100 dark:bg-emerald-950/70",
    title: "text-emerald-950 dark:text-emerald-100",
  },
  violet: {
    card: "border-violet-200/80 bg-gradient-to-br from-violet-50/90 via-white to-white dark:border-violet-900/60 dark:from-violet-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-violet-100 dark:border-violet-900/40",
    badge: "bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300",
    dot: "bg-violet-500",
    progress: "bg-violet-500",
    progressTrack: "bg-violet-100 dark:bg-violet-950/70",
    title: "text-violet-950 dark:text-violet-100",
  },
  indigo: {
    card: "border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 via-white to-white dark:border-indigo-900/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900",
    headerBorder: "border-indigo-100 dark:border-indigo-900/40",
    badge: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300",
    dot: "bg-indigo-500",
    progress: "bg-indigo-500",
    progressTrack: "bg-indigo-100 dark:bg-indigo-950/70",
    title: "text-indigo-950 dark:text-indigo-100",
  },
};

const PALETTE_ORDER = ["violet", "sky", "emerald", "amber", "rose", "indigo"];

export function getGroupTheme(groupName: string, index = 0): GroupTheme {
  const lower = groupName.toLowerCase();

  // Smart matching for Priority / Eisenhower Matrix headings
  if (lower.includes("not urgent") && lower.includes("unimportant")) {
    return THEMES.emerald;
  }
  if (lower.includes("not urgent") && lower.includes("important")) {
    return THEMES.amber;
  }
  if (lower.includes("urgent") && lower.includes("unimportant")) {
    return THEMES.sky;
  }
  if (lower.includes("urgent") && lower.includes("important")) {
    return THEMES.rose;
  }
  if (lower.includes("quick")) {
    return THEMES.indigo;
  }

  // Deterministic palette color for any custom heading (e.g. "ML Projects")
  let hash = index;
  for (let i = 0; i < groupName.length; i++) {
    hash = (hash * 31 + groupName.charCodeAt(i)) % 997;
  }
  const key = PALETTE_ORDER[Math.abs(hash) % PALETTE_ORDER.length];
  return THEMES[key];
}
