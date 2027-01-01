import { z } from "zod";
export const referenceSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
  title: z.string().trim().min(1),
  url: z.url({ protocol: /^https?$/ }).refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password;
  }, "Source URLs must not contain credentials"),
  authors: z.string().trim().min(1).optional(),
  year: z.number().int().min(1).max(9999).optional(),
  version: z.string().trim().min(1).optional(),
  venue: z.string().trim().min(1).optional(),
  doi: z.string().trim().min(1).optional(),
  accessed: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  type: z.string().trim().min(1).optional(),
});
export type ArticleReference = z.infer<typeof referenceSchema>;

export const seriesRefSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  order: z.number().int().min(1),
});
export type SeriesRef = z.infer<typeof seriesRefSchema>;

const localizedTextSchema = z
  .object({
    zh: z.string().trim().min(1).optional(),
    en: z.string().trim().min(1).optional(),
  })
  .refine(
    (value) => Boolean(value.zh || value.en),
    "At least one localized title (zh or en) is required",
  );

export const seriesItemDeclSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  order: z.number().int().min(1),
  title: localizedTextSchema,
});

export const seriesDeclSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: localizedTextSchema,
  description: localizedTextSchema.optional(),
  items: z.array(seriesItemDeclSchema).default([]),
});

export const seriesCatalogSchema = z.object({
  series: z.array(seriesDeclSchema).default([]),
});
export type SeriesCatalog = z.infer<typeof seriesCatalogSchema>;
export type SeriesDeclaration = z.infer<typeof seriesDeclSchema>;

export const articleSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  type: z.enum(["argument", "practice", "tutorial"]),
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
  series: seriesRefSchema.optional(),
  repos: z
    .array(
      z.object({
        url: referenceSchema.shape.url,
        label: z.string().trim().min(1).optional(),
      }),
    )
    .default([]),
});
export type ArticleType = z.infer<typeof articleSchema>["type"];
export type ArticleRepo = z.infer<typeof articleSchema>["repos"][number];
