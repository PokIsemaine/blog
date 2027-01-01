import json
import re
import sys

PROTECTED = re.compile(r"content/blog/[^ \t\r\n]*/(flow\.md|(?:article-)?(?:zh|en)\.mdx)")
WRITE_TOKENS = re.compile(r">>|(?<![0-9])>|tee |sed -i|cp |mv |install |dd |truncate|touch |rm |python|perl|node |ruby")
REDIRECT_NOISE = re.compile(r"[0-9]+>&[0-9]+|[0-9]+>/dev/null|&>")


def is_blocked(tool_name, command):
    if not command:
        return False
    if tool_name == "apply_patch":
        targets = re.findall(r"\*\*\* (?:(?:Update|Add|Delete) File|Move to): (.+)", command)
        return any(PROTECTED.search(target) for target in targets)
    if not PROTECTED.search(command):
        return False
    cleaned = REDIRECT_NOISE.sub("", command)
    return bool(WRITE_TOKENS.search(cleaned))


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        print("{}")
        return
    tool_input = payload.get("tool_input", {})
    command = tool_input.get("command", "") if isinstance(tool_input, dict) else ""
    if is_blocked(payload.get("tool_name", ""), command):
        reason = (
            "Blocked by the blog authoring boundary (#162/#181): agents must not "
            "create or modify content/blog/<slug>/article-{zh,en}.mdx (or legacy "
            "flow.md, zh.mdx, en.mdx). Put research, outlines, and review "
            "findings in discussion.md, draft or replacement text in "
            "drafts/article-<lang>.v<N>.mdx (plus references.bib / data/) instead."
        )
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": reason}}))
    else:
        print("{}")


if __name__ == "__main__":
    main()
