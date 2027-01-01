#!/usr/bin/env bash
# Claude Code PreToolUse hook (issue #162): deny Bash commands that write to
# human-authored article files. Reads the tool call JSON on stdin; exit 2
# blocks the call and shows the message to the model.
payload="$(cat)"
command_text="$(printf '%s' "$payload" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input", {}).get("command", ""))' 2>/dev/null)"
[ -z "$command_text" ] && exit 0
cleaned="$(printf '%s' "$command_text" | sed -E 's/[0-9]+>&[0-9]+//g; s/[0-9]+>\/dev\/null//g; s/&>//g')"
if printf '%s' "$command_text" | grep -Eq 'content/blog/[^[:space:]]*/(flow\.md|(article-)?(zh|en)\.mdx)'; then
  if printf '%s' "$cleaned" | grep -Eq '>>|>|tee |sed -i|cp |mv |install |dd |truncate|touch |rm |python|perl|node |ruby'; then
    echo "Blocked by the blog authoring boundary (#162/#181): agents must not create or modify content/blog/<slug>/article-{zh,en}.mdx (or legacy flow.md, zh.mdx, en.mdx). Put research, outlines, and review findings in discussion.md, draft or replacement text in drafts/article-<lang>.v<N>.mdx (plus references.bib / data/) instead; a human applies article body changes." >&2
    exit 2
  fi
fi
exit 0
