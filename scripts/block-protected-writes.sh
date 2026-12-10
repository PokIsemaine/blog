#!/usr/bin/env bash
# Claude Code PreToolUse hook (issue #162): deny Bash commands that write to
# human-authored article files. Reads the tool call JSON on stdin; exit 2
# blocks the call and shows the message to the model.
payload="$(cat)"
command_text="$(printf '%s' "$payload" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input", {}).get("command", ""))' 2>/dev/null)"
[ -z "$command_text" ] && exit 0
cleaned="$(printf '%s' "$command_text" | sed -E 's/[0-9]+>&[0-9]+//g; s/[0-9]+>\/dev\/null//g; s/&>//g')"
if printf '%s' "$command_text" | grep -Eq 'content/blog/[^[:space:]]*/(flow\.md|zh\.mdx|en\.mdx)'; then
  if printf '%s' "$cleaned" | grep -Eq '>>|>|tee |sed -i|cp |mv |install |dd |truncate|touch |rm |python|perl|node |ruby'; then
    echo "Blocked by the blog authoring boundary (issue #162): agents must not create or modify content/blog/<slug>/flow.md, zh.mdx, or en.mdx. Put research, proposals, and review findings in discussion.md instead; a human applies body and flow changes." >&2
    exit 2
  fi
fi
exit 0
