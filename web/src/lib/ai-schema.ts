import { z } from "zod";

export const ExtractedTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().nullable(),
  due_date: z.string().nullable(), // YYYY-MM-DD or null
  due_time: z.string().nullable(), // HH:mm (24h) or null
  priority: z.enum(["none", "low", "medium", "high"]),
  category: z.string().min(1).max(50),
  group: z.string().min(1).max(80),
  scope: z.enum(["daily", "today", "list"]),
  source_excerpt: z.string().nullable(),
  uncertainty_note: z.string().nullable(),
});

export const ExtractionResponseSchema = z.object({
  context_summary: z.string(),
  tasks: z.array(ExtractedTaskSchema),
});

export type ExtractionResponse = z.infer<typeof ExtractionResponseSchema>;

export const ExtractRequestSchema = z.object({
  images: z
    .array(
      z
        .string()
        .refine(
          (val) => val.startsWith("data:image/"),
          "Images must be base64 data URLs."
        )
    )
    .min(1, "Upload at least 1 image.")
    .max(3, "You can upload up to 3 images at a time."),
  userHint: z.string().max(500).optional(),
  currentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().max(100),
});

export const GROQ_JSON_SCHEMA = {
  name: "task_extraction",
  strict: true,
  schema: {
    type: "object",
    properties: {
      context_summary: { type: "string" },
      tasks: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: ["string", "null"] },
            due_date: { type: ["string", "null"] },
            due_time: { type: ["string", "null"] },
            priority: {
              type: "string",
              enum: ["none", "low", "medium", "high"],
            },
            category: { type: "string" },
            group: { type: "string" },
            scope: {
              type: "string",
              enum: ["daily", "today", "list"],
            },
            source_excerpt: { type: ["string", "null"] },
            uncertainty_note: { type: ["string", "null"] },
          },
          required: [
            "title",
            "description",
            "due_date",
            "due_time",
            "priority",
            "category",
            "group",
            "scope",
            "source_excerpt",
            "uncertainty_note",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["context_summary", "tasks"],
    additionalProperties: false,
  },
} as const;
