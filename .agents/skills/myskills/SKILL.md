---
name: myskills
description: Route blog research, retrieval, editing, review, and figure work to the author's private PokIsemaine/myskills repository when a shared skill is needed. Use before copying generic skills into this public repository.
---

# Shared myskills

Cross-project reusable skills are canonical in the private
`PokIsemaine/myskills` repository. This public blog repository keeps only its
own authoring workflows. Do not copy, paste, or vendor private skill content
into this repository.

## Resolve the checkout

Look for a local checkout in this order:

1. `$MYSKILLS_HOME`
2. `../myskills` from the repository root
3. `~/myskills`

Verify that the checkout's `origin` points to `PokIsemaine/myskills` before
reading it. Then read `skills/<name>/SKILL.md` from that checkout.

If no checkout exists, ask the owner to clone the private repository or run:

```sh
scripts/install-myskills-skills.sh research multi-search no-ai-slop
```

Do not fetch private skill content into a public file as a fallback.

## Route the task

| Need                                                                       | Shared skill             |
| -------------------------------------------------------------------------- | ------------------------ |
| Evidence loop, source verification, claim status, bounded parallel inquiry | `research`               |
| Retrieval across DeepXiv, Exa, WeChat, or Zhihu                            | `multi-search`           |
| Sharper line editing without changing the writer's voice                   | `no-ai-slop`             |
| Review changes by intended goal and evidence                               | `review-intention`       |
| Camera-ready paper diagrams                                                | `figgenie-paper-diagram` |
| Systems-paper raster figures                                               | `system-paper-image2`    |
| Polished standalone HTML article                                           | `beautiful-article`      |
| Visual HTML answer                                                         | `answer-me-with-html`    |

For blog work, the repository rules still control article structure, evidence
delivery, privacy, and publication. A shared skill can shape method or
expression; it cannot override the blog writing contract.
