# Fine-grained reads across seven platforms

Checked 2026-12-04 after [platform search discovery](../../channel-search/references/platform-search.md). Search results are starting points: select a detail reader for the unit needed by the claim. This guide distinguishes **live retrieved data** from **capabilities found in cached source**, and distinguishes a platform limit from a wrapper dropping information.

Available detail is not a default acquisition checklist. Apply [retrieval depth and priority](retrieval-priority.md): start with target evidence, selectively expand the context that could change the answer, and bound comments, media processing, and history by their actual cost and task priority. Skip unnecessary depth levels and keep existing access/spend limits.

No source tool was installed, no login/session import or credential extraction occurred, and no paid API, media download, or ASR operation ran. Existing gh authorization was used for public GitHub reads after anonymous REST quota was exhausted. Other platform CLIs remain unexecuted. Implementation links below pin the cached source commits identified in the search guide; their line references describe those snapshots, not a current-release or runtime guarantee.

Read only the matching platform section and the shared [capture units and completeness](#capture-units-and-completeness) notes; consult the overview table when comparing access routes.

## Available detail units

| Platform    | Finer units supported by inspected routes                                                                                                         | Access and actual verification                                                                     | Important coverage limits                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WeChat      | One article's Markdown, paragraphs, semantic headings, code blocks, links and images; account name and publication time                           | OpenCLI browser-context implementation inspected; no live article read in this round               | No separate paragraph IDs, structured figure-caption pairs, OCR, public article comments/metrics, or arbitrary account history in the inspected adapter |
| Zhihu       | Full answer text; article/answer Markdown; individual comments and nested replies with IDs and parent edges                                       | Existing browser-session routes inspected; no live authenticated read                              | Question list truncates answers to 200 characters; comment/reply caps and pagination are separate; counts are not comment bodies                        |
| Xiaohongshu | Full note description, images/size, video and subtitle URL metadata, comments and nested replies                                                  | Logged-in headless MCP and browser adapters inspected; no live note read                           | Valid signed note context required; scroll/reply limits can omit threads; media URLs do not establish image/video understanding or fetched subtitles    |
| X           | Full long-post text, parent IDs, returned context/replies, quoted posts and media metadata; separate Article Markdown                             | Existing-session OpenCLI implementation inspected; no live post read                               | Thread route fetches at most five cursor pages and defaults to 50 posts; no complete-tree guarantee or returned conversation_id                         |
| YouTube     | Video description/metadata/chapters when present; timestamped subtitle cues; bounded comments/replies via a richer extractor                      | yt-dlp documentation and OpenCLI/Agent Reach implementations inspected; no live video extraction   | Caption cues are not word alignment; some wrappers drop time or truncate comments; chosen caption language/kind can be omitted                          |
| Bilibili    | Full description, per-part CID/duration; timed danmaku; comment replies and subtitle segments when accessible                                     | **Live anonymous description, part metadata, and 15 danmaku entries retrieved**                    | Comment retrieval failed; subtitle response required login. XML is a capped snapshot. Inspected comment tools expose only bounded first-page data       |
| GitHub      | Issue/PR Markdown bodies, individual comments, code-review comments with file/line/diff/commit context; versioned code through direct file routes | **Live issue body, two comments, and two inline review comments retrieved using existing gh auth** | Must paginate; review line can be null for outdated context. Attempted raw pinned-file read failed, so that file was not read in this round             |

## WeChat and Zhihu: choose a body reader

[OpenCLI Weixin](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/weixin/download.js#L246-L407) reads the accessible article body and writes Markdown, with paragraphs/headings/links/code/images retained by conversion. It does not return a native paragraph array. `author` is the account display name, not necessarily the human byline; image download failures and unsupported SVG/canvas content can make the export incomplete.

```bash
# Existing OpenCLI/browser bridge only; real known article URL required.
opencli weixin download --url "$WECHAT_ARTICLE_URL" \
  --output ./weixin-detail --verification-timeout 0
```

Prefer the richer article export when the research needs structure, with the actual access mode recorded. No arbitrary-public-account comments or engagement-detail route was verified.

[Zhihu question lists](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/zhihu/question.js#L35-L110) emit 200-character previews. Use [answer-detail](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/zhihu/answer-detail.js#L136-L162) for full text or `download` for richer Markdown/images:

```bash
# Existing authorized browser context; inspected invocation, not executed.
opencli zhihu answer-detail "$ANSWER_ID" --max-content 0 -f json
opencli zhihu answer-comments "$ANSWER_ID" \
  --limit 20 --replies-limit 3 --order score -f json
```

[Answer comments](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/zhihu/answer-comments.js#L18-L75) contain `id,parent_id,depth,author,reply_to,likes,created_at,url,content`. Defaults are 20 root comments plus up to three replies per root, not 20 total rows. Main/reply paging exists, but requested caps and missing intermediate parents prevent a complete-tree guarantee. The answer's `comments` value is only a count. Do not confuse the `answer` or `comment` write commands with read operations.

## Xiaohongshu: preserve the full detail object

[xiaohongshu-mcp detail types](https://github.com/xpzouying/xiaohongshu-mcp/blob/795641f9ef051d8514b0ded54caf5a1658ce01b2/xiaohongshu/types.go#L110-L268) include full `desc`, author/engagement, image URLs and dimensions, video stream metadata, and comment/subcomment objects with a cursor/hasMore flag. Some video notes expose signed subtitle SRT URLs; these are links, not proof a subtitle body was fetched.

The [get_feed_detail arguments](https://github.com/xpzouying/xiaohongshu-mcp/blob/795641f9ef051d8514b0ded54caf5a1658ce01b2/mcp_server.go#L61-L69) need the actual search result's `feed_id` and `xsec_token`, plus working account access. Important implementation limits:

- Default detail returns the first ten root comments. `load_all_comments:true` still defaults to a limit of 20 and bounded scrolling; its name is not a completeness guarantee.
- `reply_limit:10` is a threshold that **skips threads with more than ten replies**, not an instruction to fetch the first ten replies in each thread. `click_more_replies` defaults false.
- A cursor can appear in output without a tool argument for explicit cursor continuation. Preserve it as a coverage fact, not proof the caller can resume from it.

[OpenCLI note/comments](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/xiaohongshu/comments.js#L362-L428) is another existing-session route. It needs the full signed URL and has bounded DOM scrolling/reply expansion. Textless image/sticker comments can be skipped. Neither a note export nor image/video URLs establish OCR, speech transcription, or visual understanding.

## X: long posts, Articles, and reply relationships

[OpenCLI thread](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/twitter/thread.js#L41-L169) prefers long Note Tweet text, retains post/parent IDs, quoted posts, returned ancestors/replies, metrics, and media URLs. Structured JSON preserves fields absent from the display table. Media durations are milliseconds; keep the unit.

```bash
# Existing authorized X browser session; inspected, not executed.
opencli twitter thread "$POST_URL" --limit 100 -f json
opencli twitter article "$POST_URL" -f json
```

The thread implementation stops after at most five cursor pages and slices to the requested limit. It can return partial results after later-page errors; absent ancestors are not recursively guaranteed. It does not emit `conversation_id` or accept a cursor-resume parameter. Its default limit is 50.

[Article extraction](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/twitter/article.js#L148-L250) is separate from thread search and exports supported Article blocks/media to Markdown, with a long-post fallback. The Agent Reach wrapper does not expose every upstream Article/limit option. Do not infer complete conversations from a high requested limit or from xurl's ability to send an API request.

## YouTube: keep cue timing and comment bodies

[OpenCLI raw transcript](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/youtube/transcript.js#L535-L654) returns cue `index,start,end,text`. Grouped transcript and chapter/speaker labels involve additional heuristics. Times represent subtitle segments, not proven word-level alignment or speaker diarization.

```bash
# Existing tools only; not executed in this investigation.
opencli youtube transcript "$VIDEO_ID" --mode raw --lang en -f json
yt-dlp --ignore-config --list-subs "$VIDEO_URL"
yt-dlp --ignore-config --skip-download --write-subs --no-write-auto-subs \
  --sub-langs 'en,zh-Hans' --sub-format vtt "$VIDEO_URL"
```

Capture original VTT/JSON3 and actual track language/kind when possible. OpenCLI raw rows do not identify the selected language/manual-auto kind. [Agent Reach's subtitle wrapper](https://github.com/Panniantong/Agent-Reach/blob/8d9ecc1f5521fe7d223cde782aaa4005695e2671/agent_reach/channels/youtube.py#L84-L109) explicitly removes VTT timing and repeated lines; its current ASR wrapper requests plain text too. Use a richer upstream representation for time-linked evidence.

[OpenCLI comments](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/youtube/comments.js#L14-L85) fetches one continuation, caps comment text at 300 characters, and returns reply counts without reply bodies. It also omits comment/parent IDs, so it cannot establish a discussion tree.

The inspected [yt-dlp documentation](https://github.com/yt-dlp/yt-dlp#extractor-arguments) supports comment/reply depth and count limits:

```bash
yt-dlp --ignore-config --skip-download --write-info-json --write-comments \
  --extractor-args 'youtube:comment_sort=new;max_comments=100,100,50,10,2' \
  "$VIDEO_URL"
```

Those limits bound total, parents, replies, replies per thread, and depth. The command was not run, and exact current comment-object schema was not audited. Do not promise all comments, all reply levels, or access to private/unavailable tracks. Captions, comment text, descriptions, and audio ASR remain separate operations.

## Bilibili: live time-linked evidence and access failures

Anonymous live sample: [BV1enHizcEk6](https://www.bilibili.com/video/BV1enHizcEk6), title “LeRobot训练SO-101机械臂ACT模型全流程解析”. The detail response supplied full description, duration 3713 seconds, `aid=115185838726982`, and first-part `cid=32316000824`. Each part has separate identifiers and metadata.

`https://comment.bilibili.com/32316000824.xml` returned 15 danmaku objects. Video-position samples:

- `660.997s`: “校准是在中间位置的”
- `2206.811s`: “这不是刚才采集的数据啊”

These are audience remarks at video positions, not speech transcripts or verified video facts. Sort by the XML `p` attribute's first numeric component; response order was not chronological. The XML declares a maximum of 8000 items, so this is a snapshot, not a complete historical export.

Two negative results matter:

- Video metadata reported **66 comments**, while `/x/v2/reply` returned `code:0`, `replies:null`, and zeroed paging. Comments were not obtained. `/x/v2/reply/main` then returned risk-control code `-352`; all Bilibili probes stopped.
- `/x/player/v2` returned `need_login_subtitle:true` and an empty track list. This is an access limitation, not evidence that the video has no subtitles. No transcript was retrieved.

[OpenCLI Bilibili subtitles](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/bilibili/subtitle.js#L37-L144) can return `from/to/content` segments with per-part selection when account access and tracks are available. [Its comments reader](https://github.com/jackwener/opencli/blob/0c4f3daa5c86a0ebb2b15ba16e69694c021ce61c/clis/bilibili/comments.js#L102-L158) has a `--parent` route for actual reply bodies but no public pagination parameter; child replies use page one. Default comment limit is 20, maximum 50.

[bilibili-cli normalization](https://github.com/jackwener/bilibili-cli/blob/f1f5fe58f416f6cfd8a6b806f6659d0244cbf08d/bili_cli/payloads.py#L97-L124) drops nested reply bodies and retains their count. Its subtitle helper selects the first part. The current Agent Reach Bilibili wrapper does not expose a comments or danmaku action. Do not assign all upstream capabilities to the wrapper.

## GitHub: exact issue and review objects

Anonymous REST reads returned 403 with `x-ratelimit-limit:60`, `x-ratelimit-remaining:0`. Existing gh authorization then retrieved public data:

- [Issue #2404](https://github.com/huggingface/lerobot/issues/2404): a 5732-character Markdown body with environment/log information, and a reported total of four comments.
- Its comments endpoint: two individual comment objects with stable IDs, author/time/body/URLs. Only the requested first page was read.
- Repository PR review comments: two objects with body, file path, commit, original line, and diff hunk. [One review](https://github.com/huggingface/lerobot/pull/3#discussion_r1507654040) points to `lerobot/common/envs/pusht.py`, line 49, at commit `2c05b75f451215ffad4a7a7217b888fd39bd9224`. Another has `line:null` and `original_line:100`; retain the original context instead of inventing a current line.

Inspected request forms:

```bash
gh api repos/huggingface/lerobot/issues/2404
gh api 'repos/huggingface/lerobot/issues/2404/comments?per_page=20'
gh api 'repos/huggingface/lerobot/pulls/comments?per_page=20'
```

The probe requested two items per comment page. Follow response pagination when the task requires additional pages. PR conversation comments, inline review comments, and full review-thread resolution are different resources; the sampled REST objects alone do not establish a complete resolved-thread tree. A raw-file read pinned to the sampled review commit was attempted but failed with a connection reset; no fresh file-body read is claimed for that attempt.

## Capture units and completeness

For adapters needing finer evidence, retain optional fields alongside the existing source receipt:

```text
unit_type: document | paragraph | answer | post | comment | caption_cue | danmaku | code_hunk
resource_id, unit_id, parent_id, text, original_url
locator: paragraph/block index OR start_seconds/end_seconds OR path/line/commit
track: language, manual/automatic/unknown, original format
coverage: requested_limit, received_count, reported_total, pages_read,
          next_cursor, has_more, reply_depth, text_truncated, partial_reason
```

This is a capture design, not every tool's native schema. Missing IDs, counts, cursors, track kinds, or timestamps stay unknown. If paragraphs are segmented locally, label the index as derived and retain the source body/version; do not claim the platform supplied permanent paragraph IDs. A returned count or `load_all` flag does not establish completeness.

Keep retrieval failures such as `unavailable`, `auth_required`, and `rate_limited` in the existing status field; record truncation and whether a detail read was requested as separate coverage fields. Preserve enough raw source to recover details lost by a convenience wrapper. For this investigation, all three delegated lanes completed; 15 external requests were attempted in total, with the actual successful reads and limitations listed above. Source-code audits establish implementation capability, not end-to-end platform reliability.
