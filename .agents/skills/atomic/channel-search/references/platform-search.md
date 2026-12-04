# Search routes for seven platforms

Checked 2026-12-04 for WeChat public accounts, Zhihu, Xiaohongshu, X, YouTube, Bilibili, and GitHub. Prefer adequate headless anonymous routes, then existing authorized fallbacks. This is a source-selection guide, not seven installed adapters.

Evidence labels below distinguish **live success**, **source inspected**, and **not runtime verified**. Source code showing a route does not prove that the platform currently accepts requests from this host. No platform tool was installed, no login/session import occurred, and no paid search, posting, or audio transcription was performed.

For article/answer bodies, nested comments, subtitle timing, danmaku, and code-review lines, see [fine-grained platform reads](../../source-read/references/platform-details.md). That follow-up records detail-reader output, truncation, pagination, and live retrieval separately from search coverage.

Read the matching platform section plus the shared discovery and coverage notes; do not load every platform's detail instructions for a single-source task. Select a detail section only when reading that evidence unit:

| Platform    | Search                               | Detail                                                                                                                       |
| ----------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| WeChat      | [Discovery](#wechat-public-accounts) | [Article body](../../source-read/references/platform-details.md#wechat-and-zhihu-choose-a-body-reader)                       |
| Zhihu       | [Discovery](#zhihu)                  | [Answers and comments](../../source-read/references/platform-details.md#wechat-and-zhihu-choose-a-body-reader)               |
| Xiaohongshu | [Discovery](#xiaohongshu)            | [Notes and replies](../../source-read/references/platform-details.md#xiaohongshu-preserve-the-full-detail-object)            |
| X           | [Discovery](#x--twitter)             | [Posts and Articles](../../source-read/references/platform-details.md#x-long-posts-articles-and-reply-relationships)         |
| YouTube     | [Discovery](#youtube)                | [Captions and comments](../../source-read/references/platform-details.md#youtube-keep-cue-timing-and-comment-bodies)         |
| Bilibili    | [Discovery](#bilibili)               | [Parts and danmaku](../../source-read/references/platform-details.md#bilibili-live-time-linked-evidence-and-access-failures) |
| GitHub      | [Discovery](#github)                 | [Issues and reviews](../../source-read/references/platform-details.md#github-exact-issue-and-review-objects)                 |

Implementation snapshots inspected for these guides (cached archive identities resolved and remote commits verified on 2026-12-04):

- `jackwener/opencli`: `0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c`.
- `Panniantong/Agent-Reach`: `8d9ecc1f5521fe7d223cde782aaa4005695e2671`.
- `xpzouying/xiaohongshu-mcp`: `795641f9ef051d8514b0ded54caf5a1658ce01b2`.
- `jackwener/bilibili-cli`: `f1f5fe58f416f6cfd8a6b806f6659d0244cbf08d`.

These are source-inspection versions, not installed tools or platform reliability guarantees. Other mutable documentation/repository links are discovery references; recheck exact options before using a different tool version.

## Public web discovery across platforms

These are query templates for an available search engine, not native platform search or a guarantee of indexed coverage:

```text
site:mp.weixin.qq.com/s "具身智能"
site:zhihu.com/question "具身智能"
site:zhuanlan.zhihu.com "具身智能"
site:xiaohongshu.com "LeRobot"
site:x.com "LeRobot"
site:twitter.com "LeRobot"
site:youtube.com/watch "LeRobot"
site:bilibili.com/video "LeRobot"
site:github.com "LeRobot"
```

Check the actual result hostname and URL path before assigning platform coverage. The search engine can ignore a site restriction or return off-domain material. Deduplicate canonical URLs, retain original publisher links, and read the original content. Search snippets are not article text, complete threads, comments, or video transcripts.

Live checks: AnySearch anonymous queries for `site:mp.weixin.qq.com 具身智能` and `site:xiaohongshu.com LeRobot` returned successful envelopes with zero results. Bing's regional response to the WeChat query contained off-domain results, while the tested Zhihu query showed no results. These findings bound those queries only; they do not show that the platform has no relevant content.

## WeChat public accounts

**Anonymous candidate:** Sogou WeChat has separate article and account search routes:

```text
https://weixin.sogou.com/weixin?type=2&query=具身智能
https://weixin.sogou.com/weixin?type=1&query=机器之心
```

URL-encode the query when making a request. Type 2 discovers articles; type 1 discovers accounts. Use an available HTTP client for the bounded request; the source card does not require a shared search wrapper.

**Live status:** plain anonymous article and account requests returned HTTP 200 with zero-byte bodies. This is failed retrieval, not a successful zero-result search. Do not classify Sogou as operational here merely because it needs no account.

**Fallback:** try public indexed article discovery and read a known `mp.weixin.qq.com/s...` original. [OpenCLI's Weixin adapter](https://github.com/jackwener/opencli/tree/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/weixin) supports article export, not a demonstrated global keyword-search service. Its browser route requires an existing browser bridge; it is not a standalone anonymous HTTP search adapter. For more complete in-app search, this investigation has not verified a headless automation route or a public no-auth whole-platform API.

Read scope: preserve account, title, publication date, and original article URL. A search redirect, login page, or verification page is not article text. Time filters do not prove that every returned date or article version was verified.

## Zhihu

**Anonymous candidate:** public web discovery of questions and columns, then individual page reads. Direct anonymous native search returned **HTTP 403** in this investigation.

**Existing-session fallback, source inspected:** [OpenCLI Zhihu search](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/zhihu/search.js) declares a browser-cookie strategy and supports result types `all`, `answer`, `article`, and `question`:

```bash
# Requires an existing OpenCLI/Chrome bridge and authorized Zhihu session.
opencli zhihu search '具身智能' --type answer --limit 5
```

The adapter executes the site's search API inside the existing page session. It is not an anonymous API just because a CLI invokes it. Search output includes title/type/author/votes/URL; read the selected answer or article separately.

**API fallback candidate:** [Zhihu's data platform](https://developer.zhihu.com) advertises API/MCP/Skills access. An anonymous GET to `https://developer.zhihu.com/api/v1/content/zhihu_search?Query=具身智能` returned HTTP 200 with `Code: 20001`, `Message: Authorization failed`. This verifies a reachable authentication-gated route, not a working authorized search. Successful authorization, permissions, result schema, pricing, and date filters were not verified. Do not request a key as the first step when a permitted route can already answer the task.

## Xiaohongshu

**Anonymous candidate:** public indexed pages can discover some notes, but cannot promise native-search coverage or completeness.

**Live status:** `https://www.xiaohongshu.com/search_result?keyword=LeRobot&source=web_explore_feed` returned HTTP 200 HTML containing the search title and login prompts. No useful note-result list was established. Do not count the page shell as search success.

**Headless, existing-login fallback:** [xiaohongshu-mcp](https://github.com/xpzouying/xiaohongshu-mcp) defaults to headless execution, but its [`search_feeds` tool](https://github.com/xpzouying/xiaohongshu-mcp/blob/795641f9ef051d8514b0ded54caf5a1658ce01b2/mcp_server.go) explicitly requires login. Source-inspected invocation:

```json
{ "tool": "search_feeds", "arguments": { "keyword": "具身智能" } }
```

Use the actual connected MCP schema; this JSON illustrates the tool and arguments, not a universal MCP transport envelope. An already configured local REST service also exposes `/api/v1/feeds/search`; its service protection and account state must be checked separately.

**Alternative existing-session route:** [OpenCLI Xiaohongshu search](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/xiaohongshu/search.js):

```bash
# Requires an existing browser bridge and authorized Xiaohongshu session.
opencli xiaohongshu search '具身智能' --limit 5
```

Its current implementation navigates in-site and reads rendered result cards, detecting login/security walls. A subsequent note read needs the returned identifiers and signed link parameters; preserve those rather than fabricating a bare note URL. Search, note text, comments, images, and video understanding are distinct coverage.

## X / Twitter

**Anonymous candidate:** public web indexing with both `site:x.com` and `site:twitter.com`; retain original `/status/` links. No stable anonymous native-search success was established in this investigation. Indexed snippets can be stale and do not establish a complete thread or replies.

**Existing-session fallback, source inspected:** [OpenCLI Twitter search](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/twitter/search.js):

```bash
opencli twitter search 'LeRobot' --product live --limit 5
opencli twitter search 'LeRobot' --has links --exclude retweets --limit 5
```

It uses the existing browser session, not a public unauthenticated endpoint. [Agent Reach's Twitter wrapper](https://github.com/Panniantong/Agent-Reach/blob/8d9ecc1f5521fe7d223cde782aaa4005695e2671/agent_reach/channels/twitter.py) forwards `agent-reach twitter search 'LeRobot' --limit 5` to OpenCLI and marks the channel experimental. These commands were not executed.

**Developer-API fallback:** the official [xurl CLI](https://github.com/xdevplatform/xurl) was inspected. It requires an X developer app and supports OAuth and app-only bearer authentication; ordinary website login does not supply API entitlement. Raw API GET paths can be sent through xurl, but current search endpoint entitlements, pricing, archive coverage, and rate limits were not verified here. The official search documentation timed out. Do not classify this as a free or anonymous route.

Native-web search operators and developer-API operators differ. Use the inspected adapter's `--has`, `--exclude`, and `--product` flags rather than copying unchecked operator strings between routes.

## YouTube

**Headless anonymous candidate, source inspected:** [yt-dlp upstream documentation](https://github.com/yt-dlp/yt-dlp#readme) supports search prefixes; [Agent Reach's YouTube implementation](https://github.com/Panniantong/Agent-Reach/blob/8d9ecc1f5521fe7d223cde782aaa4005695e2671/agent_reach/channels/youtube.py) shows separate search, metadata, subtitle, and transcription actions.

```bash
# Existing yt-dlp; ignore saved config to keep this an unauthenticated template.
# Search returns flat video metadata without downloading media.
yt-dlp --ignore-config --flat-playlist --dump-json 'ytsearch5:LeRobot dataset'

# Separate metadata/body-availability and caption checks for a selected video.
yt-dlp --ignore-config --dump-json --skip-download 'VIDEO_URL'
yt-dlp --ignore-config --list-subs 'VIDEO_URL'
```

If a usable caption track exists, a separate `--skip-download --write-subs --write-auto-subs --sub-langs 'zh.*,en.*' --sub-format vtt` request can fetch it. Video descriptions, caption inventories, and automatically generated summaries are not a transcript. ASR additionally requires permitted audio access and a transcription backend; the inspected wrapper uses Groq/OpenAI credentials. It is a separate operation and cost.

**Live status:** yt-dlp was not installed or executed, and anonymous YouTube page reads failed to connect in the delegated probes. Source inspection does not prove this host can avoid YouTube's login/verification restrictions. Stop and report actual access errors instead of silently importing cookies.

**API candidate:** the [YouTube Data API search reference](https://developers.google.com/youtube/v3/docs/search/list) is a possible project-credential route for metadata. This official page and caption API pages did not return usable content in this investigation, so current quota, price, access grants, and caption-download permissions remain unverified. No API call was made.

## Bilibili

**Live-success anonymous route:** a site Web API returned `code: 0` and 20 video results for `LeRobot`, without authentication:

```bash
curl --fail --silent --show-error --max-time 20 --get \
  'https://api.bilibili.com/x/web-interface/search/type' \
  --data-urlencode 'search_type=video' \
  --data-urlencode 'keyword=LeRobot' \
  --data-urlencode 'page=1'
```

This is an observed Web endpoint, not a guaranteed stable official developer API contract. Observe its application-level `code`, not HTTP status alone. Record risk-control errors or limits without identity changes or cookie collection. Results include title, author, BV identifier, description, and video metadata; they do not establish subtitle or full-video content.

**CLI candidate, source inspected:** [bilibili-cli](https://github.com/jackwener/bilibili-cli):

```bash
bili search 'LeRobot' --type video --max 5
```

The documentation says most commands work without login, but the CLI also has automatic existing-cookie discovery. Do not assume every invocation is anonymous; the direct HTTP template above makes the access mode clearer. Subtitles and account features require authentication according to the inspected documentation. The CLI was not installed or run.

## GitHub

**Live-success anonymous routes:** repository search returned matching repositories, and issue search returned six matches for the inspected query. Code search without authentication returned **HTTP 401: Requires authentication**, consistent with the [search API documentation](https://docs.github.com/en/rest/search/search).

```bash
curl --fail --silent --show-error --max-time 20 --get \
  'https://api.github.com/search/repositories' \
  --data-urlencode 'q=lerobot language:Python' \
  --data-urlencode 'per_page=5'

curl --fail --silent --show-error --max-time 20 --get \
  'https://api.github.com/search/issues' \
  --data-urlencode 'q=repo:huggingface/lerobot streaming_encoding is:issue' \
  --data-urlencode 'per_page=5'
```

PR search uses the issue-search endpoint with `is:pr`. Once a repository is known, resolve the relevant commit and read files directly, or search an existing checkout with `rg`. Public file reads do not require global code-search access.

**Existing-auth CLI fallback, syntax locally checked:**

```bash
gh search repos lerobot --language Python --limit 5
gh search issues streaming_encoding --repo huggingface/lerobot --include-prs --limit 5
gh search code streaming_encoding --repo huggingface/lerobot --limit 5
```

Record gh's access as authenticated/managed when it uses existing credentials. Observe shared-IP and search rate limits across lanes. Finding a repository, issue, or matching code does not verify shipped behavior; retain commit/version and the supporting passage.

## Coverage and integration choice

All seven platforms have a concrete discovery template and a scoped fallback. Live native anonymous success was established for Bilibili video search and GitHub repository/issue search. WeChat/Sogou, Zhihu, Xiaohongshu, X, and YouTube do not have demonstrated native anonymous success from this environment in these probes. Public-index queries also failed to produce useful platform results for the tested WeChat/Xiaohongshu cases.

Three delegated lanes were planned. The WeChat/Zhihu and Xiaohongshu/Bilibili agents ended with infrastructure errors; the coordinator recovered their saved HTTP responses and downloaded source archives. The X/YouTube lane completed a failure-and-source-inspection report; the coordinator separately retrieved yt-dlp's and xurl's upstream README files. Exact request accounting from one interrupted lane could not be reconstructed. Its allocation was not released, no further requests were dispatched from it, and the original global cap is not claimed as independently proven.

Use the existing public-web, anonymous-search, GitHub, and managed-retrieval cards with this guide. Dedicated platform cards should be added only with the selected route's actual dependency and access contract. Prioritize the verified anonymous GitHub/Bilibili routes, then evaluate yt-dlp's search on an appropriate network. Treat browser-session routes as optional authorized capabilities, and expose source coverage gaps instead of starting logins or setup for every failed query.
