import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const runner = resolve("scripts/ai-review.ts");
const tsx = pathToFileURL(require.resolve("tsx")).href;
const reportTemplate = await readFile(
  "example/review-result-template.md",
  "utf8",
);
async function installReportTemplate(dir: string) {
  await mkdir(join(dir, "example"), { recursive: true });
  await writeFile(
    join(dir, "example/review-result-template.md"),
    reportTemplate,
  );
  for (const name of ["article-length", "pr-issue-link"]) {
    const path = `review-rules/06-other/${name}.md`;
    await mkdir(join(dir, "review-rules/06-other"), { recursive: true });
    await writeFile(join(dir, path), await readFile(path, "utf8"));
  }
}
for (const apiKey of ["fake-test-key", ""]) {
  test(`AI review skips rules/config/docs-only changes without external requests (${apiKey ? "with" : "without"} API key)`, async () => {
    const dir = await mkdtemp(join(tmpdir(), "writing-review-skip-"));
    try {
      await installReportTemplate(dir);
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
      git("init", "--quiet");
      git("config", "user.name", "Test");
      git("config", "user.email", "test@example.com");
      await mkdir(join(dir, "content/blog/post"), { recursive: true });
      await writeFile(
        join(dir, "content/blog/post/en.mdx"),
        "Unchanged article.",
      );
      git("add", ".");
      git("commit", "--quiet", "-m", "base");
      const base = git("rev-parse", "HEAD");
      await mkdir(join(dir, "review-rules"), { recursive: true });
      await mkdir(join(dir, ".github"));
      await writeFile(
        join(dir, "review-rules/correctness.md"),
        "# Evidence\n<!-- review-rule: RR-ART-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> Check evidence.",
      );
      await writeFile(join(dir, ".github/ai-review.json"), "{}");
      await writeFile(join(dir, "README.md"), "Updated review documentation.");
      git("add", ".");
      git("commit", "--quiet", "-m", "rules and documentation");
      const head = git("rev-parse", "HEAD");
      const mock = join(dir, "mock.mjs");
      await writeFile(
        mock,
        `import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url) => {
  appendFileSync('requests.log', String(url) + '\\n');
  throw new Error('External requests must not occur for skipped reviews');
};`,
      );
      await writeFile(join(dir, "requests.log"), "");
      const result = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        {
          cwd: dir,
          env: {
            ...process.env,
            AI_API_KEY: apiKey,
            GITHUB_TOKEN: "fake-github",
            GITHUB_REPOSITORY: "owner/repo",
            PR_NUMBER: "11",
            PR_BODY: "Rules, configuration and documentation only.",
            BASE_SHA: base,
            HEAD_SHA: head,
            GITHUB_STEP_SUMMARY: join(dir, "summary.md"),
            GITHUB_OUTPUT: join(dir, "outputs"),
          },
          encoding: "utf8",
          timeout: 30000,
        },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.equal(await readFile(join(dir, "requests.log"), "utf8"), "");
      assert.match(
        await readFile(join(dir, "outputs"), "utf8"),
        /review_required=false/,
      );
      assert.match(
        await readFile(join(dir, "outputs"), "utf8"),
        /status=skipped/,
      );
      assert.match(
        await readFile(join(dir, "summary.md"), "utf8"),
        /No changed articles or directly dependent articles to review\./,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
}
test("AI review uses scoped context, retries transient errors, redacts keys and updates its own comment", async () => {
  const dir = await mkdtemp(join(tmpdir(), "writing-review-"));
  try {
    await installReportTemplate(dir);
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "--quiet");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    await mkdir(join(dir, "content/blog/post"), { recursive: true });
    await mkdir(join(dir, "src/components/interactive"), { recursive: true });
    await writeFile(join(dir, "content/blog/post/en.mdx"), "Original");
    await mkdir(join(dir, "content/blog/unrelated"));
    await writeFile(
      join(dir, "content/blog/unrelated/en.mdx"),
      "UNRELATED_SENTINEL",
    );
    git("add", ".");
    git("commit", "--quiet", "-m", "base");
    const base = git("rev-parse", "HEAD");
    await writeFile(
      join(dir, "content/blog/post/en.mdx"),
      'import { Demo } from "@/components/interactive/demo";\n\nA claim.',
    );
    await writeFile(join(dir, "content/blog/post/zh.mdx"), "翻译");
    await writeFile(
      join(dir, "src/components/interactive/demo.tsx"),
      'import { model } from "./model";\nexport const Demo=()=>model;',
    );
    await writeFile(
      join(dir, "src/components/interactive/model.ts"),
      "export const model=42;",
    );
    git("add", ".");
    git("commit", "--quiet", "-m", "article");
    const head = git("rev-parse", "HEAD");
    await mkdir(join(dir, ".github/review-skills"), { recursive: true });
    await writeFile(
      join(dir, ".github/ai-review.json"),
      JSON.stringify({
        prompt: "CUSTOM_PROMPT",
        skills: [".github/review-skills/test.md"],
      }),
    );
    await writeFile(join(dir, ".github/review-skills/test.md"), "CUSTOM_SKILL");
    await mkdir(join(dir, "review-rules/01-article"), { recursive: true });
    await mkdir(join(dir, "review-rules/05-presentation/figures"), {
      recursive: true,
    });
    await writeFile(join(dir, "review-rules/README.md"), "INDEX_NOT_GUIDANCE");
    await writeFile(
      join(dir, "review-rules/01-article/correctness.md"),
      "# Evidence\n<!-- review-rule: RR-ART-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> RULE_SENTINEL: Check evidence.",
    );
    await writeFile(
      join(dir, "review-rules/05-presentation/figures/quality.md"),
      "# Figure\n<!-- review-rule: RR-FIG-GENERAL -->\n## 建议\n- <!-- check: 001 --> FIGURE_RULE_SENTINEL: Check figure readability.",
    );
    const mock = join(dir, "mock.mjs");
    await writeFile(
      mock,
      `import {appendFileSync,writeFileSync} from 'node:fs';
let calls=0;
let batchCount=0;
let batchCoverage;
let batchRejectStatus = false;
const coverage='| RR-ART-GENERAL.001 | Evidence | '+(process.env.REJECT_RESPONSE?'未通过':'建议')+' | content/blog/post/en.mdx；content/blog/post/zh.mdx；读者与证据 | 核对正文第 1 行；建议补充依据。 |';
const valid=()=>['# Review 结果','Review-Status: '+(process.env.REJECT_RESPONSE || batchRejectStatus?'reject':'accept'),'','## 审查统计','模型填写的999将被脚本替换。','','## 分类逐项审查','| 编码 | Rule | 结果 | 覆盖对象与具体条目 | 依据与结论 |','| --- | --- | --- | --- | --- |',process.env.MISSING_RULE_ROW?'':(batchCoverage ?? coverage),process.env.DUPLICATE_RULE_ROW?coverage:'','','## 文章核心','The article makes one bounded claim.','','## 结构与表达检查','章节、段落和句间衔接已核对。','','## 严格禁止项',process.env.REJECT_RESPONSE?'- 【严格禁止】缺少核心证据。':'无。','','## 建议','- 【建议】Leak '+process.env.AI_API_KEY+' and clarify the claim. 修改：Clarify the claim.','','## 待核验与限制','无。'].join('\\n');
const invalid=()=> process.env.INVALID_STATUS==='duplicate'
 ? 'Review-Status: accept\\nReview-Status: reject'
 : process.env.INVALID_STATUS==='unknown' ? 'Review-Status: approved' : 'Review was not completed.';
globalThis.fetch=async (url,init)=>{
 if(url.includes('/chat/completions') || url.endsWith('/messages')){
  if(process.env.GITHUB_FAILURE==='model')return new Response('secret model body',{status:401});
  calls++;
  appendFileSync('model-calls.log',String(calls)+'\\n');
  if(calls===1)return new Response('',{status:429,headers:{'retry-after':'0.001'}});
  if(process.env.AI_PROVIDER==='deepseek' && url!=='https://api.deepseek.com/chat/completions')throw Error('Wrong DeepSeek endpoint');
  writeFileSync('context.json',init.body);
  if(process.env.BATCH_MODE){
    batchCount++;
    batchRejectStatus = Boolean(process.env.BATCH_REJECT_STATUS_FIRST && batchCount===1);
    const payload=JSON.parse(init.body);
    const input=payload.messages.find(m=>m.role==='user').content;
    const facts=JSON.parse(input.slice(input.indexOf('{')).split('\\n\\nPREVIOUS REVIEW')[0].split('\\n\\nARTICLE CONTEXT')[0]);
    appendFileSync('batches.log',JSON.stringify(facts.ruleCatalog.map(r=>r.code))+'\\n');
    if(batchCount===2 && process.env.BATCH_FAIL_SECOND)return new Response('failed second batch',{status:401});
    batchCoverage=facts.ruleCatalog.map(r=>'| '+r.code+' | Evidence | '+(process.env.BATCH_REJECT_FIRST && batchCount===1?'未通过':'通过')+' | '+r.scope.join('；')+' | 核对正文第 1 行。 '+process.env.AI_API_KEY+' '+process.env.GITHUB_TOKEN+' @someone |').join('\\n');
  }
  if(process.env.INVALID_RESPONSE || process.env.INVALID_STATUS)return Response.json({choices:[{message:{content:invalid()}}]});
  if(process.env.RETRY_ONCE && calls===2)return Response.json({choices:[{message:{content:'Review was not completed.'}}]});
  const text=valid()+(process.env.OVERSIZED_RESPONSE?'x'.repeat(61000):'');
  if(process.env.AI_PROVIDER==='anthropic')return Response.json({stop_reason:process.env.TRUNCATED_RESPONSE?'max_tokens':'end_turn',content:[{type:'text',text}]});
  return Response.json({choices:[{finish_reason:process.env.TRUNCATED_RESPONSE?'length':'stop',message:{content:text}}]});
 }
 if(process.env.GITHUB_FAILURE==='network')throw Error(process.env.GITHUB_TOKEN+' '+process.env.AI_API_KEY+' private article');
 if(process.env.GITHUB_FAILURE==='query')return new Response('github secret response body',{status:503,headers:{'x-github-request-id':'query-request-123','retry-after':'0.001'}});
 if(process.env.GITHUB_FAILURE==='malformed')return new Response('private article',{status:200});
 if(init.method==='PATCH' || init.method==='POST'){
  if(['publish','create'].includes(process.env.GITHUB_FAILURE))return new Response('github publish response body',{status:403,headers:{'x-github-request-id':'publish-request-456'}});
  writeFileSync('posted.json',init.body);return Response.json({});
 }
 if(process.env.GITHUB_FAILURE==='create')return Response.json([]);
 return Response.json([{id:42,user:{login:'github-actions[bot]'},body:'<!-- systems-notebook-ai-review -->\\nAdvisory AI review · abcdef1\\n\\n\`\`\`json\\n{"结论":"reject","建议":["previous conclusion"]}\\n\`\`\`'}]);
};`,
    );
    const env = {
      ...process.env,
      AI_API_KEY: "fake-test-key",
      AI_MODEL: "mock-model",
      AI_PROVIDER: "openai-compatible",
      AI_BASE_URL: "https://mock.invalid/v1",
      GITHUB_TOKEN: "fake-github",
      GITHUB_REPOSITORY: "owner/repo",
      PR_NUMBER: "1",
      PR_BODY: "Closes #3",
      BASE_SHA: base,
      HEAD_SHA: head,
      GITHUB_ACTIONS: "",
      GITHUB_STEP_SUMMARY: join(dir, "summary.md"),
      GITHUB_OUTPUT: join(dir, "outputs"),
    };
    let result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      await readFile(join(dir, "outputs"), "utf8"),
      /review_required=true/,
    );
    assert.match(await readFile(join(dir, "outputs"), "utf8"), /status=accept/);
    const context = await readFile(join(dir, "context.json"), "utf8");
    assert.ok(context.includes("local interactive model"));
    assert.ok(context.includes("翻译"));
    assert.ok(context.includes("CUSTOM_PROMPT"));
    assert.ok(context.includes("CUSTOM_SKILL"));
    assert.ok(context.includes("RULE_SENTINEL"));
    assert.ok(!context.includes("FIGURE_RULE_SENTINEL"));
    assert.ok(!context.includes("INDEX_NOT_GUIDANCE"));
    assert.ok(context.includes("reviewer-structure"));
    assert.ok(context.includes("previous conclusion"));
    assert.ok(!context.includes("UNRELATED_SENTINEL"));
    const posted = await readFile(join(dir, "posted.json"), "utf8");
    assert.ok(posted.includes("[REDACTED]"));
    assert.ok(!posted.includes("fake-test-key"));
    const comment = JSON.parse(posted).body;
    assert.ok(comment.startsWith("<!-- systems-notebook-ai-review -->\n"));
    assert.match(comment, /^Review-Status: accept$/m);
    assert.match(comment, /## 文章核心/);
    assert.match(comment, /## 审查统计/);
    assert.match(comment, /## 分类逐项审查/);
    assert.match(comment, /RR-OTH-ARTICLE-LENGTH.001/);
    assert.match(comment, /RR-OTH-PR-ISSUE-LINK.001/);
    assert.match(comment, /合计 \| 4 \| 3 \| 2 \| 1 \| 0 \| 0 \| 0 \| 1/);
    assert.doesNotMatch(comment, /999/);
    assert.match(comment, /## 严格禁止项/);
    assert.doesNotMatch(comment, /```json/);
    assert.equal(JSON.parse(context).response_format, undefined);
    for (const scenario of [
      { REJECT_RESPONSE: "1", expected: "reject" },
      { AI_API_KEY: "", expected: "incomplete" },
    ]) {
      const { expected, ...overrides } = scenario;
      const response = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        { cwd: dir, env: { ...env, ...overrides }, encoding: "utf8" },
      );
      assert.equal(response.status, 0, response.stderr);
      const report = await readFile(join(dir, "ai-review.md"), "utf8");
      assert.match(report, new RegExp(`^Review-Status: ${expected}$`, "m"));
      const check = spawnSync(
        process.execPath,
        [
          "--import",
          tsx,
          resolve("scripts/check-ai-review.ts"),
          join(dir, "ai-review.md"),
        ],
        { encoding: "utf8" },
      );
      assert.equal(check.status, 1);
    }
    await rm(join(dir, "context.json"), { force: true });
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      {
        cwd: dir,
        env: { ...env, PR_BODY: "No issue link." },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      await readFile(join(dir, "context.json"), "utf8").catch(() => null),
      null,
      "Issue-link rejection must not call the AI",
    );
    const issueComment = JSON.parse(
      await readFile(join(dir, "posted.json"), "utf8"),
    ).body;
    assert.ok(issueComment.includes("review-rules/06-other/pr-issue-link.md"));
    assert.match(issueComment, /^Review-Status: reject$/m);
    assert.ok(issueComment.includes("## 严格禁止项"));
    assert.match(issueComment, /合计 \| 4 \| 1 \| 0 \| 0 \| 1 \| 0 \| 2 \| 1/);
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      {
        cwd: dir,
        env: { ...env, AI_PROVIDER: "deepseek", AI_BASE_URL: "" },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    const deepseekPayload = JSON.parse(
      await readFile(join(dir, "context.json"), "utf8"),
    );
    assert.equal(deepseekPayload.thinking?.type, "enabled");
    assert.equal(deepseekPayload.max_tokens, 16000);
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env: { ...env, ADVISORY_RESPONSE: "1" }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    const advisoryComment = JSON.parse(
      await readFile(join(dir, "posted.json"), "utf8"),
    ).body;
    assert.match(advisoryComment, /^Review-Status: accept$/m);
    assert.ok(advisoryComment.includes("【建议】"));
    for (const variable of [
      "MISSING_RULE_ROW",
      "DUPLICATE_RULE_ROW",
      "TRUNCATED_RESPONSE",
    ]) {
      const invalidCoverage = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        { cwd: dir, env: { ...env, [variable]: "1" }, encoding: "utf8" },
      );
      assert.equal(invalidCoverage.status, 0, invalidCoverage.stderr);
      assert.match(
        invalidCoverage.stderr,
        /reason=(contract|provider_response) attempts=2/,
      );
      const report = await readFile(join(dir, "ai-review.md"), "utf8");
      assert.match(report, /^Review-Status: incomplete$/m);
      assert.match(report, /未审查/);
    }
    for (const provider of ["deepseek", "anthropic"]) {
      const cutoff = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        {
          cwd: dir,
          env: {
            ...env,
            AI_PROVIDER: provider,
            AI_BASE_URL: "",
            TRUNCATED_RESPONSE: "1",
          },
          encoding: "utf8",
        },
      );
      assert.equal(cutoff.status, 0, cutoff.stderr);
      assert.match(cutoff.stderr, /reason=provider_response attempts=2/);
      assert.match(
        await readFile(join(dir, "ai-review.md"), "utf8"),
        /^Review-Status: incomplete$/m,
      );
    }
    const oversized = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env: { ...env, OVERSIZED_RESPONSE: "1" }, encoding: "utf8" },
    );
    assert.equal(oversized.status, 0, oversized.stderr);
    const oversizedSummary = await readFile(join(dir, "ai-review.md"), "utf8");
    const fullReport = await readFile(join(dir, "ai-review.full.md"), "utf8");
    assert.match(oversizedSummary, /^Review-Status: incomplete$/m);
    assert.match(oversizedSummary, /报告超出/);
    assert.ok(oversizedSummary.length < 60000);
    assert.ok(fullReport.length > 60000);
    assert.match(fullReport, /## 待核验与限制/);
    assert.match(fullReport, /^Review-Status: incomplete$/m);
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env: { ...env, INVALID_RESPONSE: "1" }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      await readFile(join(dir, "ai-review.md"), "utf8"),
      /本地 AI review 未完成，仅警告/,
    );
    assert.match(result.stderr, /category=invalid_model_output/);
    assert.match(result.stderr, /attempts=2/);
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      {
        cwd: dir,
        env: { ...env, GITHUB_ACTIONS: "true", INVALID_RESPONSE: "1" },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    assert.ok(
      (await readFile(join(dir, "ai-review.md"), "utf8")).includes(
        "invalid after one status-repair retry",
      ),
    );
    assert.match(result.stderr, /category=invalid_model_output/);
    assert.match(result.stderr, /attempts=2/);
    await writeFile(join(dir, "model-calls.log"), "");
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env: { ...env, RETRY_ONCE: "1" }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      (await readFile(join(dir, "model-calls.log"), "utf8")).trim(),
      "1\n2\n3",
    );
    for (const invalid of ["duplicate", "unknown"]) {
      result = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        {
          cwd: dir,
          env: { ...env, INVALID_STATUS: invalid, GITHUB_ACTIONS: "true" },
          encoding: "utf8",
        },
      );
      assert.equal(
        result.status,
        1,
        "Do not accept ambiguous or unsupported status declarations",
      );
    }
    await writeFile(
      join(dir, ".github/ai-review.json"),
      JSON.stringify({ skills: ["../outside.md"] }),
    );
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env, encoding: "utf8" },
    );
    assert.equal(
      result.status,
      1,
      "Reject skills outside the trusted checkout",
    );
    await writeFile(join(dir, ".github/ai-review.json"), "{}");
    for (const failure of [
      "query",
      "publish",
      "create",
      "network",
      "model",
      "malformed",
    ] as const) {
      await writeFile(join(dir, "summary.md"), "");
      result = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        {
          cwd: dir,
          env: {
            ...env,
            GITHUB_FAILURE: failure,
            AI_API_KEY: "github-secret-key",
          },
          encoding: "utf8",
        },
      );
      assert.equal(result.status, 1, `Report GitHub ${failure} failure`);
      const operation = {
        query: "GitHub query comments",
        publish: "GitHub update comment",
        create: "GitHub create comment",
        network: "GitHub query comments",
        model: "model request",
        malformed: "GitHub query comments response validation",
      }[failure];
      assert.match(result.stderr, new RegExp(`stage=${operation}`));
      if (failure === "network")
        assert.match(result.stderr, /category=network_error/);
      else
        assert.match(
          result.stderr,
          new RegExp(
            `status=${{ query: 503, publish: 403, create: 403, model: 401, malformed: 200 }[failure]}`,
          ),
        );
      if (["query", "publish", "create"].includes(failure))
        assert.match(
          result.stderr,
          /request_id=(query-request-123|publish-request-456)/,
        );
      assert.doesNotMatch(
        result.stdout + result.stderr,
        /github-secret-key|fake-github|github secret response body|github publish response body|secret model body|private article|Clarify the claim/,
      );
      const summary = await readFile(join(dir, "summary.md"), "utf8");
      if (failure !== "model") {
        assert.match(summary, /# Review 结果/);
        assert.match(summary, /comment publication failed/);
        assert.doesNotMatch(summary, /AI review unavailable/);
        assert.match(
          await readFile(join(dir, "ai-review.md"), "utf8"),
          /Clarify the claim/,
        );
      }
    }
    // Exercise the actual request/merge path with more than one model batch.
    await writeFile(
      join(dir, "review-rules/01-article/correctness.md"),
      "# Evidence\n<!-- review-rule: RR-ART-GENERAL -->\n## 严格禁止\n" +
        Array.from(
          { length: 23 },
          (_, i) =>
            `- <!-- check: ${String(i + 1).padStart(3, "0")} --> Check evidence ${i + 1}.`,
        ).join("\n"),
    );
    for (const scenario of [
      { expected: "accept" },
      { expected: "incomplete", BATCH_FAIL_SECOND: "1" },
      { expected: "reject", BATCH_FAIL_SECOND: "1", BATCH_REJECT_FIRST: "1" },
      {
        expected: "reject",
        BATCH_FAIL_SECOND: "1",
        BATCH_REJECT_STATUS_FIRST: "1",
      },
    ]) {
      const { expected, ...overrides } = scenario;
      await writeFile(join(dir, "batches.log"), "");
      const batched = spawnSync(
        process.execPath,
        ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
        {
          cwd: dir,
          env: {
            ...env,
            BATCH_MODE: "1",
            AI_REVIEW_CONCURRENCY: "1",
            ...overrides,
          },
          encoding: "utf8",
        },
      );
      assert.equal(
        batched.status,
        overrides.BATCH_FAIL_SECOND ? 1 : 0,
        batched.stderr,
      );
      const report = await readFile(join(dir, "ai-review.md"), "utf8");
      assert.match(report, new RegExp(`^Review-Status: ${expected}$`, "m"));
      assert.doesNotMatch(report, /fake-test-key|fake-github|@someone/);
      const batches = (await readFile(join(dir, "batches.log"), "utf8"))
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as string[]);
      assert.deepEqual(
        batches.map((b) => b.length),
        [20, 3],
      );
      assert.equal(new Set(batches.flat()).size, 23);
      if (!overrides.BATCH_FAIL_SECOND)
        assert.match(report, /合计 \| 26 \| 25 \| 25 \| 0 \| 0 \| 0 \| 0 \| 1/);
    }
    await writeFile(join(dir, "content/blog/post/en.mdx"), "x".repeat(18001));
    git("add", ".");
    git("commit", "--quiet", "-m", "overlong article");
    const longHead = git("rev-parse", "HEAD");
    await rm(join(dir, "context.json"), { force: true });
    await writeFile(join(dir, "model-calls.log"), "");
    result = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      {
        cwd: dir,
        env: { ...env, BASE_SHA: head, HEAD_SHA: longHead },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(join(dir, "model-calls.log"), "utf8"), "");
    assert.equal(
      await readFile(join(dir, "context.json"), "utf8").catch(() => null),
      null,
      "An overlong article must fail deterministically without a model call",
    );
    const lengthComment = JSON.parse(
      await readFile(join(dir, "posted.json"), "utf8"),
    ).body;
    assert.ok(
      lengthComment.includes("review-rules/06-other/article-length.md"),
    );
    assert.match(lengthComment, /^Review-Status: reject$/m);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("AI review runs orthogonal specialists in parallel with scoped guidance and preserves reject", async () => {
  const dir = await mkdtemp(join(tmpdir(), "writing-review-parallel-"));
  try {
    await installReportTemplate(dir);
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
    git("init", "--quiet");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    await mkdir(join(dir, "content/blog/post"), { recursive: true });
    await writeFile(join(dir, "content/blog/post/article-zh.mdx"), "旧文。");
    git("add", ".");
    git("commit", "--quiet", "-m", "base");
    const base = git("rev-parse", "HEAD");
    await writeFile(
      join(dir, "content/blog/post/article-zh.mdx"),
      "![图](/a.svg)\n\n正文。",
    );
    git("add", ".");
    git("commit", "--quiet", "-m", "update");
    const head = git("rev-parse", "HEAD");

    await mkdir(join(dir, "review-rules/01-article"), { recursive: true });
    await mkdir(join(dir, "review-rules/05-presentation/figures"), {
      recursive: true,
    });
    await mkdir(join(dir, "review-rules/06-other"), { recursive: true });
    await writeFile(
      join(dir, "review-rules/01-article/general.md"),
      "# Core\n<!-- review-rule: RR-ART-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> CORE_ONLY_SENTINEL",
    );
    await writeFile(
      join(dir, "review-rules/05-presentation/figures/image.md"),
      "# Fig\n<!-- review-rule: RR-FIG-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> FIG_ONLY_SENTINEL",
    );
    await writeFile(
      join(dir, "review-rules/06-other/occams-razor.md"),
      "# Occam\n<!-- review-rule: RR-OTH-OCCAM -->\n## 严格禁止\n- <!-- check: 001 --> OCCAM_ONLY_SENTINEL",
    );

    const mock = join(dir, "mock-parallel.mjs");
    await writeFile(
      mock,
      `import { appendFileSync, writeFileSync } from "node:fs";
let inflight = 0;
let maxInflight = 0;
globalThis.fetch = async (url, init) => {
  if (url.includes("/chat/completions")) {
    inflight++;
    maxInflight = Math.max(maxInflight, inflight);
    const body = JSON.parse(init.body);
    const system = body.messages[0].content;
    const user = body.messages[1].content;
    const facts = JSON.parse(user.slice(user.indexOf("{")).split("\\n\\nPREVIOUS REVIEW")[0].split("\\n\\nARTICLE CONTEXT")[0]);
    const codes = facts.ruleCatalog.map((r) => r.code);
    appendFileSync("specialists.log", JSON.stringify({
      codes,
      hasCore: system.includes("CORE_ONLY_SENTINEL"),
      hasFig: system.includes("FIG_ONLY_SENTINEL"),
      hasOccam: system.includes("OCCAM_ONLY_SENTINEL"),
    }) + "\\n");
    await new Promise((r) => setTimeout(r, 80));
    writeFileSync("max-inflight.txt", String(maxInflight));
    inflight--;
    if (process.env.FAIL_OCCAM && codes.includes("RR-OTH-OCCAM.001")) {
      return new Response("fail occam", { status: 401 });
    }
    const rejectHere = Boolean(process.env.REJECT_FIG && codes.includes("RR-FIG-GENERAL.001"));
    const rows = facts.ruleCatalog.map((r) =>
      "| " + r.code + " | Rule | " + (rejectHere ? "未通过" : "通过") + " | " + r.scope.join("；") + " | 依据。 |"
    ).join("\\n");
    const text = [
      "# Review 结果",
      "Review-Status: " + (rejectHere ? "reject" : "accept"),
      "",
      "## 审查统计",
      "placeholder",
      "",
      "## 分类逐项审查",
      "| 编码 | Rule | 结果 | 覆盖对象与具体条目 | 依据与结论 |",
      "| --- | --- | --- | --- | --- |",
      rows,
      "",
      "## 文章核心",
      "单篇测试。",
      "",
      "## 结构与表达检查",
      "已完成。",
      "",
      "## 严格禁止项",
      rejectHere ? "- 违禁项。" : "无。",
      "",
      "## 建议",
      "无。",
      "",
      "## 待核验与限制",
      "无。",
    ].join("\\n");
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: text } }] });
  }
  return Response.json({});
};`,
    );

    const env = {
      ...process.env,
      AI_API_KEY: "fake-key",
      AI_MODEL: "mock-model",
      AI_PROVIDER: "openai-compatible",
      AI_BASE_URL: "https://mock.invalid/v1",
      AI_REVIEW_CONCURRENCY: "4",
      PR_BODY: "Closes #181",
      BASE_SHA: base,
      HEAD_SHA: head,
    };

    const ok = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      { cwd: dir, env, encoding: "utf8" },
    );
    assert.equal(ok.status, 0, ok.stderr);
    const maxInflight = Number(
      await readFile(join(dir, "max-inflight.txt"), "utf8"),
    );
    assert.ok(
      maxInflight >= 2,
      `expected parallel requests, got ${maxInflight}`,
    );
    const log = (await readFile(join(dir, "specialists.log"), "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.equal(log.length, 3);
    assert.deepEqual(
      log.find((x) => x.codes.includes("RR-ART-GENERAL.001")),
      {
        codes: ["RR-ART-GENERAL.001"],
        hasCore: true,
        hasFig: false,
        hasOccam: false,
      },
    );
    assert.deepEqual(
      log.find((x) => x.codes.includes("RR-FIG-GENERAL.001")),
      {
        codes: ["RR-FIG-GENERAL.001"],
        hasCore: false,
        hasFig: true,
        hasOccam: false,
      },
    );
    assert.deepEqual(
      log.find((x) => x.codes.includes("RR-OTH-OCCAM.001")),
      {
        codes: ["RR-OTH-OCCAM.001"],
        hasCore: false,
        hasFig: false,
        hasOccam: true,
      },
    );
    const okReport = await readFile(join(dir, "ai-review.md"), "utf8");
    assert.match(okReport, /^Review-Status: accept$/m);
    assert.match(
      okReport,
      /AI review \(reviewer-structure \+ reviewer-presentation \+ reviewer-occam\)/,
    );

    const partialReject = spawnSync(
      process.execPath,
      ["--import", tsx, "--import", pathToFileURL(mock).href, runner],
      {
        cwd: dir,
        env: { ...env, REJECT_FIG: "1", FAIL_OCCAM: "1" },
        encoding: "utf8",
      },
    );
    assert.equal(partialReject.status, 1);
    const rejectReport = await readFile(join(dir, "ai-review.md"), "utf8");
    assert.match(rejectReport, /^Review-Status: reject$/m);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
