import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import {
  ExtractRequestSchema,
  ExtractionResponseSchema,
  GROQ_JSON_SCHEMA,
} from "./src/lib/ai-schema";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_ENDPOINT = "https://api.groq.com/openai/v1/models";
const DEFAULT_MODEL = "qwen/qwen3.8-27b";
const MAX_REQUEST_BYTES = 15 * 1024 * 1024; // 15 MB safety cap
const FETCH_TIMEOUT_MS = 45000;

function groqApiPlugin(env: Record<string, string>): Plugin {
  const apiKey = (env.GROQ_API_KEY || process.env.GROQ_API_KEY || "").trim();
  const model = (env.GROQ_MODEL || process.env.GROQ_MODEL || DEFAULT_MODEL).trim();

  return {
    name: "groq-api-proxy",
    configureServer(server) {
      server.middlewares.use("/api/health", async (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        if (!apiKey || apiKey === "your_groq_api_key_here") {
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              configured: false,
              connected: false,
              model,
              message: "GROQ_API_KEY is not set in .env.local yet.",
            })
          );
          return;
        }

        try {
          const upstream = await fetch(GROQ_MODELS_ENDPOINT, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(15000),
          });
          if (!upstream.ok) {
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                configured: true,
                connected: false,
                model,
                message:
                  upstream.status === 401
                    ? "GROQ_API_KEY is invalid or expired."
                    : `Groq returned HTTP ${upstream.status}.`,
              })
            );
            return;
          }
          const data = (await upstream.json()) as { data?: Array<{ id: string }> };
          const modelAvailable = data.data?.some((m) => m.id === model) ?? true;
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              configured: true,
              connected: true,
              model,
              modelAvailable,
              message: modelAvailable
                ? `Connected to Groq. Model ${model} is available.`
                : `Connected to Groq, but ${model} was not listed in available models.`,
            })
          );
        } catch {
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              configured: true,
              connected: false,
              model,
              message: "Could not reach Groq API. Check your internet connection.",
            })
          );
        }
      });

      server.middlewares.use("/api/extract", async (req, res) => {
        res.setHeader("Content-Type", "application/json");
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method not allowed." }));
          return;
        }

        if (!apiKey || apiKey === "your_groq_api_key_here") {
          res.statusCode = 500;
          res.end(
            JSON.stringify({
              error:
                "GROQ_API_KEY is not configured. Add it to .env.local and restart the dev server.",
            })
          );
          return;
        }

        // Safely collect body as Buffers with size limit
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        try {
          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > MAX_REQUEST_BYTES) {
              res.statusCode = 413;
              res.end(
                JSON.stringify({
                  error: "Request payload too large. Try fewer or smaller images.",
                })
              );
              return;
            }
            chunks.push(buf);
          }
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: "Failed to read request body." }));
          return;
        }

        let body: unknown;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: "Invalid JSON body." }));
          return;
        }

        const parsed = ExtractRequestSchema.safeParse(body);
        if (!parsed.success) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              error: parsed.error.issues[0]?.message || "Invalid request payload.",
            })
          );
          return;
        }

        const { images, userHint, currentDate, timezone } = parsed.data;
        const systemPrompt = [
          "You are a precise task-extraction assistant.",
          "Analyze the uploaded image(s) for their actual context (e.g., handwritten notes, timetable, assignment instructions, screenshot, chat, checklist) — do not just dump raw OCR.",
          "Extract every distinct, actionable task you find.",
          "",
          "STRICT ANTI-HALLUCINATION RULES:",
          "- NEVER invent missing dates, times, priorities, or details.",
          "- If a due date is not clearly stated or directly implied by an explicit relative phrase (like 'tomorrow' or 'next Monday'), set due_date to null.",
          "- If a due time is not stated, set due_time to null.",
          "- If priority is not indicated or clearly urgent from a deadline/wording (e.g., 'URGENT', 'ASAP'), set priority to 'none'.",
          "- If you resolve a relative date using today's date, note that assumption briefly in uncertainty_note.",
          "- If handwriting or text is unclear/ambiguous, explain what was uncertain in uncertainty_note.",
          "- Always keep source_excerpt as a short quote/label from the image when available, or null.",
          "- Use simple, action-oriented task titles.",
          "- Set `scope` accurately for each task:",
          "  • 'daily' — ONLY for repeating daily habits/routines (e.g. 'Daily workout', 'Read 20 pages', 'Solve 2 DSA problems', 'Daily revision').",
          "  • 'today' — ONLY for one-off items clearly meant for today.",
          "  • 'list' — for separate project collections, roadmaps, Priority Matrix items, assignments, or multi-item lists (default when unsure).",
          "- Group related items under a clear, short `group` heading matching the image's structure! Examples:",
          "  • If the image lists 7 ML projects, put all 7 under group: 'ML Projects'.",
          "  • If the image is a Priority Matrix / Eisenhower Matrix, use exact quadrant headings like 'Urgent & Important', 'Not Urgent & Important', 'Urgent & Unimportant', 'Not Urgent & Unimportant' (and set priority accordingly: high for Urgent & Important, medium for Not Urgent & Important, low for Urgent & Unimportant, none for Not Urgent & Unimportant).",
          "  • If it's a timetable or syllabus, group by subject/day (e.g., 'Monday Classes' or 'DBMS Assignments').",
          "  • Otherwise use a clean topic heading (never dump everything into vague 'General' if there's an obvious heading).",
          "- Use categories like: Personal, Work, Study, Errands, Health, Finance, General (pick the closest match).",
          "- Date format must be YYYY-MM-DD (or null). Time format must be 24h HH:mm (or null).",
          `- Today's date is ${currentDate} (timezone: ${timezone}).`,
        ].join("\n");

        const userContent = [
          {
            type: "text",
            text: userHint?.trim()
              ? `Extract actionable tasks from the image(s). User note: ${userHint.trim()}`
              : "Extract all actionable tasks from the image(s).",
          },
          ...images.map((url) => ({
            type: "image_url",
            image_url: { url },
          })),
        ];

        try {
          const upstream = await fetch(GROQ_ENDPOINT, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            body: JSON.stringify({
              model,
              temperature: 0.1,
              max_completion_tokens: 4096,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userContent },
              ],
              response_format: {
                type: "json_schema",
                json_schema: GROQ_JSON_SCHEMA,
              },
            }),
          });

          if (!upstream.ok) {
            const errorText = await upstream.text().catch(() => "");
            let message = `Groq API error (${upstream.status}).`;
            if (upstream.status === 401) {
              message = "Invalid GROQ_API_KEY. Please verify your key in .env.local.";
            } else if (upstream.status === 413) {
              message = "Image payload is too large for Groq. Try fewer or smaller images.";
            } else if (upstream.status === 429) {
              message = "Groq rate limit reached. Please wait a moment and try again.";
            } else if (errorText) {
              try {
                const errJson = JSON.parse(errorText) as {
                  error?: { message?: string };
                };
                if (errJson?.error?.message) {
                  message = errJson.error.message;
                }
              } catch {
                // keep default message
              }
            }
            res.statusCode = upstream.status;
            res.end(JSON.stringify({ error: message }));
            return;
          }

          const data = (await upstream.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawContent = data.choices?.[0]?.message?.content;
          if (!rawContent) {
            res.statusCode = 502;
            res.end(JSON.stringify({ error: "Empty response received from Groq." }));
            return;
          }

          let parsedContent: unknown;
          try {
            parsedContent = JSON.parse(rawContent);
          } catch {
            res.statusCode = 502;
            res.end(
              JSON.stringify({
                error: "AI returned malformed JSON. Please try again.",
              })
            );
            return;
          }

          const validated = ExtractionResponseSchema.safeParse(parsedContent);
          if (!validated.success) {
            res.statusCode = 502;
            res.end(
              JSON.stringify({
                error: "AI returned unexpected task format. Please try again.",
              })
            );
            return;
          }

          res.statusCode = 200;
          res.end(JSON.stringify({ model, ...validated.data }));
        } catch (err) {
          const isTimeout =
            err instanceof Error &&
            (err.name === "TimeoutError" || err.name === "AbortError");
          res.statusCode = isTimeout ? 504 : 500;
          res.end(
            JSON.stringify({
              error: isTimeout
                ? "Groq API request timed out. Please try again."
                : err instanceof Error
                ? err.message
                : "Failed to connect to Groq API.",
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss(), groqApiPlugin(env)],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
