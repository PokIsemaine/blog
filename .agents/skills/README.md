# Repository skills

This directory contains skills that are specific to this public blog repository.
Reusable, cross-project skills live in the private
[`PokIsemaine/myskills`](https://github.com/PokIsemaine/myskills) repository.

Do not copy private skill content into this public repository. The bridge skill
[`myskills/SKILL.md`](myskills/SKILL.md) locates a local checkout and routes
research, retrieval, editing, review, and figure work to the canonical skills.

## Install shared skills

Create symlinks in the local Codex skills directory:

```sh
scripts/install-myskills-skills.sh research multi-search no-ai-slop
```

The script looks for the checkout at `$MYSKILLS_HOME`, `../myskills`, or
`~/myskills`, verifies that its `origin` points to `PokIsemaine/myskills`, and
links the requested skill folders into `${CODEX_HOME:-$HOME/.codex}/skills`.
It never writes into this repository.

Use `--dry-run` to preview the links and `--check` to verify an existing
installation. With no skill arguments, it imports `research` and `multi-search`.
If a different skill already owns a name, the script refuses to replace it;
rerun with `--force` only when the shared version should take that name.

## Local skills

| Skill                           | Purpose                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `blog-writing`                  | Article type, discussion, flow, drafting, translation, and publication workflow             |
| `content-expression-ablation`   | Remove or replace expression layers without changing facts, evidence, or the article spine  |
| `interactive-experiment-figure` | Decide whether an experiment figure needs interaction and specify its evidence and controls |
| `knowledge-gap-issue`           | Turn a durable missing-concept question into a scoped GitHub issue                          |
| `myskills`                      | Bridge to the private shared-skill repository                                               |
| `reproducible-experiment`       | Pin experiment artifacts, protocols, results, and reproduction boundaries                   |
