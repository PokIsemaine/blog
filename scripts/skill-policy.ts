import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { frontmatter } from "../src/lib/frontmatter";

export const SKILL_MAX_LINES = {
  capabilities: 60,
  workflow: 80,
} as const;

type SkillKind = keyof typeof SKILL_MAX_LINES;

const skillFrontmatterSchema = z.object({
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().min(1),
});

export type SkillInfo = {
  kind: SkillKind;
  name: string;
  path: string;
  lines: number;
  maxLines: number;
};

function countLines(text: string): number {
  const normalized = text.replace(/\r\n/g, "\n");
  if (!normalized.length) return 0;
  const trimmed = normalized.endsWith("\n")
    ? normalized.slice(0, -1)
    : normalized;
  return trimmed.split("\n").length;
}

/**
 * Validate repository skills under .agents/skills/{capabilities,workflow}:
 * enforce valid frontmatter, directory/name match, and line-count budgets.
 */
export async function validateSkills(
  root = ".agents/skills",
): Promise<SkillInfo[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const results: SkillInfo[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name !== "capabilities" && entry.name !== "workflow") {
      throw new Error(
        `${root}: unexpected skill group directory ${JSON.stringify(entry.name)}; expected "capabilities" or "workflow"`,
      );
    }
    const kind = entry.name as SkillKind;
    const maxLines = SKILL_MAX_LINES[kind];
    const kindDir = join(root, kind);
    const skillDirs = await readdir(kindDir, { withFileTypes: true });

    for (const skillDir of skillDirs) {
      if (!skillDir.isDirectory()) continue;
      const skillPath = join(kindDir, skillDir.name, "SKILL.md");
      let source: string;
      try {
        source = await readFile(skillPath, "utf8");
      } catch (error) {
        throw new Error(
          `${skillPath}: missing SKILL.md (${(error as Error).message})`,
        );
      }
      const parsed = skillFrontmatterSchema.safeParse(frontmatter(source));
      if (!parsed.success) {
        throw new Error(
          `${skillPath}: invalid frontmatter: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
        );
      }
      if (parsed.data.name !== skillDir.name) {
        throw new Error(
          `${skillPath}: frontmatter name ${JSON.stringify(parsed.data.name)} must match directory ${JSON.stringify(skillDir.name)}`,
        );
      }
      const lines = countLines(source);
      if (lines > maxLines) {
        throw new Error(
          `${skillPath}: ${lines} lines exceeds ${kind} limit of ${maxLines}; move details to references/`,
        );
      }
      results.push({
        kind,
        name: parsed.data.name,
        path: skillPath,
        lines,
        maxLines,
      });
    }
  }

  return results.sort((a, b) => a.path.localeCompare(b.path));
}
