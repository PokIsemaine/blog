# Systems and AI figure vocabulary

These are reusable semantic idioms, not a decorative icon catalogue. Use only the units supported by
the article or source and keep one visual grammar per figure.

## Systems figures

Common families are `pipeline`, `layered-stack`, `request-path`, `control-data`, `host-device`,
`hub-spoke`, `replicated-grid`, `baseline-vs-ours`, `overview-with-inset`, `control-loop`, and
`dataflow-dag`. Start a brief with the system boundary, required components, main path, secondary
control/feedback paths, and one novelty highlight.

Useful primitives include user/client, server/service, process/container, scheduler, queue, cache,
database/object store, network/RPC, CPU/GPU, memory/device, lock/security boundary, attacker, and
telemetry. A cylinder or server pictogram does not prove deployment; labels and the prose do.

## AI figures

Common Figure 1 reader tasks are `stage-pipeline`, `model-anatomy`, `side-by-side-contrast`,
`worked-walkthrough`, `concept-schematic`, `scope-overview`, `actor-interaction`, and
`contribution-mosaic`.

Useful primitives include prompt, token strip, embedding, encoder/decoder, Transformer block,
attention, adapter/LoRA, dataset, dataloader, loss, evaluator, retriever, agent, tool/browser,
multimodal input, and output sample. Use trainable/frozen markers only when training state matters.
Use baseline/prior/ours markers only when the comparison is supported.

## Encoding defaults

- Solid arrows normally carry the main data path; reserve dashed or dotted paths for one declared
  meaning such as control, optional, feedback, gradient, or telemetry.
- A pale region or box groups a stage or role; one strong accent should identify the contribution,
  changed element, evidence span, or verdict. Do not use the same red for both failure and novelty.
- A card/document can denote a sample, prompt, record, or page; a strip can denote tokens, patches,
  or embeddings; a circle can denote an operator or state; a cylinder can denote storage.
- Steps, panel letters, repeat counts, frozen/trainable markers, and check/cross verdicts carry distinct
  meanings. Do not use one marker for multiple meanings without a key.
- Icons may abbreviate a known object but cannot be the only explanation of a component or relation.
