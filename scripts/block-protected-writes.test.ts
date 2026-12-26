import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";

function runCodexHook(toolName: string, command: string) {
  const input = JSON.stringify({
    tool_name: toolName,
    tool_input: { command },
  });
  const result = spawnSync("python3", [".codex/block-protected-writes.py"], {
    input,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout) as {
    hookSpecificOutput?: { permissionDecision?: string };
  };
}

function runClaudeHook(command: string) {
  const input = JSON.stringify({ tool_input: { command } });
  return spawnSync("bash", ["scripts/block-protected-writes.sh"], {
    input,
    encoding: "utf8",
  });
}

const patch = (header: string, body: string) =>
  `*** Begin Patch\n${header}\n@@\n${body}\n*** End Patch`;

test("codex hook denies apply_patch writes to protected files", () => {
  for (const header of [
    "*** Update File: content/blog/demo/article-zh.mdx",
    "*** Add File: content/blog/demo/article-en.mdx",
    "*** Update File: content/blog/demo/flow.md",
    "*** Add File: content/blog/demo/zh.mdx",
    "*** Delete File: content/blog/demo/en.mdx",
    "*** Update File: content/blog/demo/discussion.md\n*** Move to: content/blog/demo/article-zh.mdx",
    "*** Update File: content/blog/demo/discussion.md\n*** Move to: content/blog/demo/flow.md",
  ]) {
    const out = runCodexHook("apply_patch", patch(header, "-a\n+b"));
    assert.equal(out.hookSpecificOutput?.permissionDecision, "deny", header);
  }
});

test("codex hook allows discussion, references.bib, data snapshots, and reads", () => {
  const discussionPatch = runCodexHook(
    "apply_patch",
    patch(
      "*** Update File: content/blog/demo/discussion.md",
      "+这里提到 article-zh.mdx 和 flow.md 的正文也不拦截",
    ),
  );
  assert.deepEqual(discussionPatch, {});
  assert.deepEqual(
    runCodexHook(
      "apply_patch",
      patch("*** Update File: content/blog/demo/references.bib", "+@misc{a,}"),
    ),
    {},
  );
  assert.deepEqual(
    runCodexHook(
      "apply_patch",
      patch("*** Add File: content/blog/demo/data/metrics.json", "+{}"),
    ),
    {},
  );
  assert.deepEqual(
    runCodexHook("Bash", "cat content/blog/demo/article-zh.mdx 2>&1"),
    {},
  );
  assert.deepEqual(
    runCodexHook("Bash", "cat content/blog/demo/flow.md 2>&1"),
    {},
  );
  assert.deepEqual(
    runCodexHook("Bash", "echo x >> content/blog/demo/discussion.md"),
    {},
  );
  assert.deepEqual(
    runCodexHook("Bash", "echo x >> content/blog/demo/references.bib"),
    {},
  );
  assert.deepEqual(
    runCodexHook("Bash", "echo '{}' > content/blog/demo/data/x.json"),
    {},
  );
});

test("codex hook denies bash writes and tolerates invalid input", () => {
  for (const cmd of [
    "echo x >> content/blog/demo/article-zh.mdx",
    "echo x >> content/blog/demo/article-en.mdx",
    "echo x >> content/blog/demo/zh.mdx",
  ]) {
    const out = runCodexHook("Bash", cmd);
    assert.equal(out.hookSpecificOutput?.permissionDecision, "deny", cmd);
  }
  const garbage = spawnSync("python3", [".codex/block-protected-writes.py"], {
    input: "not-json",
    encoding: "utf8",
  });
  assert.equal(garbage.status, 0);
  assert.equal(garbage.stdout.trim(), "{}");
});

test("claude hook blocks writes to protected files only", () => {
  assert.equal(
    runClaudeHook("echo x >> content/blog/demo/article-zh.mdx").status,
    2,
  );
  assert.equal(
    runClaudeHook("echo x >> content/blog/demo/article-en.mdx").status,
    2,
  );
  assert.equal(runClaudeHook("echo x >> content/blog/demo/flow.md").status, 2);
  assert.equal(
    runClaudeHook("sed -i s/a/b/ content/blog/demo/zh.mdx").status,
    2,
  );
  assert.equal(
    runClaudeHook("cat content/blog/demo/article-zh.mdx 2>&1").status,
    0,
  );
  assert.equal(
    runClaudeHook("echo x >> content/blog/demo/discussion.md").status,
    0,
  );
  assert.equal(
    runClaudeHook("echo x >> content/blog/demo/references.bib").status,
    0,
  );
  assert.equal(
    runClaudeHook("echo '{}' > content/blog/demo/data/x.json").status,
    0,
  );
});
