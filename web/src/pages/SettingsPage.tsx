import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CheckCircle2,
  Download,
  Loader2,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { db, exportAllData, importAllData } from "@/lib/db";

interface HealthResponse {
  configured: boolean;
  connected: boolean;
  model: string;
  message: string;
}

export function SettingsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const taskCount = useLiveQuery(() => db.tasks.count(), []) ?? 0;
  const collectionCount = useLiveQuery(() => db.collections.count(), []) ?? 0;

  useEffect(() => {
    void checkHealth();
  }, []);

  const checkHealth = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/health");
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
    } catch {
      setHealth({
        configured: false,
        connected: false,
        model: "qwen/qwen3.8-27b",
        message: "Could not reach local API server.",
      });
    } finally {
      setChecking(false);
    }
  };

  const handleExport = async () => {
    const json = await exportAllData();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aitodo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({
      text: `Backup exported (${taskCount} tasks, ${collectionCount} collection items).`,
    });
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const { tasksCount, collectionCount: colCount } = await importAllData(text);
      setStatusMsg({
        text: `Imported ${tasksCount} task(s) and ${colCount} collection item(s).`,
      });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Failed to import backup.",
        isError: true,
      });
    }
  };

  const handleClearTasks = async () => {
    if (!window.confirm(`Delete all ${taskCount} locally saved task(s)? This cannot be undone.`)) {
      return;
    }
    await db.tasks.clear();
    setStatusMsg({ text: "All local tasks cleared." });
  };

  const handleClearCollection = async () => {
    if (
      !window.confirm(
        `Delete all ${collectionCount} saved collection item(s)? Your categories will remain.`
      )
    ) {
      return;
    }
    await db.collections.clear();
    setStatusMsg({ text: "All collection items cleared." });
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your Groq connection and local browser backups.
        </p>
      </div>

      {/* Groq Status */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 space-y-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Groq Vision API</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Key is loaded securely from{" "}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env.local</code>
            </p>
          </div>
          <button
            onClick={checkHealth}
            disabled={checking}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Test Connection
          </button>
        </div>

        {health && (
          <div
            className={`flex items-start gap-2.5 rounded-xl p-3 text-xs ${
              health.connected
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
            }`}
          >
            {health.connected ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-medium">{health.message}</p>
              <p className="mt-0.5 opacity-80">Model: {health.model}</p>
            </div>
          </div>
        )}
      </section>

      {/* Backup */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 space-y-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-sm font-semibold">Local Data Backup</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Stored locally in this browser&apos;s IndexedDB:{" "}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {taskCount} task(s)
            </span>{" "}
            and{" "}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {collectionCount} collection item(s)
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export All JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImport(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={handleClearTasks}
            disabled={taskCount === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:hover:bg-rose-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Tasks ({taskCount})
          </button>
          <button
            onClick={handleClearCollection}
            disabled={collectionCount === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:hover:bg-rose-950/50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Collection ({collectionCount})
          </button>
        </div>
      </section>

      {statusMsg && (
        <p
          className={`text-xs font-medium ${
            statusMsg.isError
              ? "text-rose-600 dark:text-rose-400"
              : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </div>
  );
}
