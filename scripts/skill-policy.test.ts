import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SKILL_MAX_LINES, validateSkills } from "./skill-policy";

test("repository skills pass frontmatter, naming, and line-count limits", async () => {
  const skills = await validateSkills(".agents/skills");
  assert.ok(skills.length >= 11);
  for (const skill of skills) {
    assert.ok(
      skill.lines <= SKILL_MAX_LINES[skill.kind],
      `${skill.path} has ${skill.lines} lines (limit ${SKILL_MAX_LINES[skill.kind]})`,
    );
  }
});

test("validateSkills rejects overlong capability/workflow, mismatched name, and stray dirs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "skill-policy-"));
  t.after(() => rm(root, { recursive: true, force: true }));

  await mkdir(join(root, "capabilities/cap-a"), { recursive: true });
  await mkdir(join(root, "workflow/wf-a"), { recursive: true });
  await writeFile(
    join(root, "capabilities/cap-a/SKILL.md"),
    `---\nname: cap-a\ndescription: Short capability.\n---\n` +
      "line\n".repeat(60),
  );
  await assert.rejects(
    () => validateSkills(root),
    /exceeds capabilities limit of 60/,
  );

  await writeFile(
    join(root, "capabilities/cap-a/SKILL.md"),
    `---\nname: wrong-name\ndescription: Bad name.\n---\nBody.\n`,
  );
  await assert.rejects(() => validateSkills(root), /must match directory/);

  await writeFile(
    join(root, "capabilities/cap-a/SKILL.md"),
    `---\nname: cap-a\ndescription: Good capability.\n---\nBody.\n`,
  );
  await writeFile(
    join(root, "workflow/wf-a/SKILL.md"),
    `---\nname: wf-a\ndescription: Too long workflow.\n---\n` +
      "line\n".repeat(80),
  );
  await assert.rejects(
    () => validateSkills(root),
    /exceeds workflow limit of 80/,
  );

  await writeFile(
    join(root, "workflow/wf-a/SKILL.md"),
    `---\nname: wf-a\ndescription: Good workflow.\n---\nBody.\n`,
  );
  await mkdir(join(root, "misc"));
  await assert.rejects(() => validateSkills(root), /unexpected skill group/);
});
