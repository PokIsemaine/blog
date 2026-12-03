import { z } from "zod";
export const referenceSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1),
  url: z.url({ protocol: /^https?$/ }).refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password;
  }, "Source URLs must not contain credentials"),
  authors: z.string().trim().min(1).optional(),
  year: z.number().int().min(1).max(9999).optional(),
  version: z.string().trim().min(1).optional(),
});
export type ArticleReference = z.infer<typeof referenceSchema>;

export const articleSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  type: z.enum(["argument", "practice"]),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  lang: z.enum(["en", "zh"]),
  status: z.enum(["draft", "published"]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
      "Invalid date",
    ),
  tags: z.array(z.string()).default([]),
  references: z
    .array(referenceSchema)
    .default([])
    .refine(
      (references) =>
        new Set(references.map((reference) => reference.id)).size ===
        references.length,
      "Reference IDs must be unique within an article",
    ),
});
