#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/install-myskills-skills.sh [--dry-run] [--check] [--force] [skill ...]

Link shared Codex skills from a local checkout of the private
PokIsemaine/myskills repository into ${CODEX_HOME:-$HOME/.codex}/skills.

Source checkout resolution:
  $MYSKILLS_HOME
  ../myskills from this repository root
  ~/myskills

Pass explicit shared skill names; there are no default imports.
Research is maintained locally at .agents/skills/workflow/research/SKILL.md.
Channel retrieval is configured by the local channel-search source cards and source-read routes.

Options:
  --dry-run  Print the links without creating them
  --check    Verify that the requested skills are linked
  --force    Replace an existing symlink that points to another skill
  -h, --help Show this help
USAGE
}

mode="install"
force=0
skills=()
for arg in "$@"; do
  case "$arg" in
    --dry-run) mode="dry-run" ;;
    --check) mode="check" ;;
    --force) force=1 ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      echo "error: unknown option: $arg" >&2
      usage >&2
      exit 2
      ;;
    research | channel-search | source-read | research-search | multi-search)
      echo "error: $arg is no longer imported from myskills for this repository." >&2
      echo "Read .agents/skills/workflow/research/SKILL.md and invoke .agents/skills/capabilities/channel-search/SKILL.md or .agents/skills/capabilities/source-read/SKILL.md." >&2
      exit 2
      ;;
    *) skills+=("$arg") ;;
  esac
done

if ((${#skills[@]} == 0)); then
  usage >&2
  exit 2
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"

find_source() {
  local candidate
  for candidate in "${MYSKILLS_HOME:-}" "$repo_root/../myskills" "$HOME/myskills"; do
    [ -n "$candidate" ] || continue
    if [ -d "$candidate/skills" ]; then
      (cd "$candidate" && pwd -P)
      return 0
    fi
  done
  return 1
}

if ! source_root="$(find_source)"; then
  echo "error: no myskills checkout found" >&2
  echo "Set MYSKILLS_HOME or clone the private repository at ~/myskills." >&2
  exit 1
fi

remote="$(git -C "$source_root" remote get-url origin 2>/dev/null || true)"
case "$remote" in
  *PokIsemaine/myskills*) ;;
  *)
    echo "error: unexpected origin for $source_root: ${remote:-<none>}" >&2
    echo "Expected the private PokIsemaine/myskills repository." >&2
    exit 1
    ;;
esac

target_root="${CODEX_HOME:-$HOME/.codex}/skills"
status=0

for skill in "${skills[@]}"; do
  case "$skill" in
    */* | *..* | "")
      echo "error: invalid skill name: $skill" >&2
      status=1
      continue
      ;;
  esac

  src="$source_root/skills/$skill"
  dst="$target_root/$skill"

  if [ ! -f "$src/SKILL.md" ]; then
    echo "error: missing $src/SKILL.md" >&2
    status=1
    continue
  fi

  if [ -L "$dst" ] && [ "$(readlink "$dst")" = "$src" ]; then
    echo "ok: $skill -> $src"
    continue
  fi

  if [ "$mode" = "check" ]; then
    echo "missing: $skill is not linked at $dst" >&2
    status=1
    continue
  fi

  if [ -e "$dst" ] || [ -L "$dst" ]; then
    if [ "$force" -ne 1 ] || [ ! -L "$dst" ]; then
      current="$(readlink "$dst" 2>/dev/null || printf '<not a symlink>')"
      echo "error: $dst already exists and points to $current" >&2
      echo "Rerun with --force to replace an existing symlink." >&2
      status=1
      continue
    fi
  fi

  if [ "$mode" = "dry-run" ]; then
    if [ -L "$dst" ]; then
      echo "would replace: $dst -> $src"
    else
      echo "would link: $dst -> $src"
    fi
    continue
  fi

  mkdir -p "$target_root"
  ln -sfn "$src" "$dst"
  echo "linked: $dst -> $src"
done

exit "$status"
