# Figure types by reader task

Choose the most specific type that matches the question. A mixed figure is checked per subfigure.
Interactive, animated, and video presentation adds rules to the content type.

| Type                  | Reader question                                                                       | Required elements                                                                            | Main failure to prevent                                        |
| --------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Evidence/media        | What real object, input, output, screenshot, or sample should I inspect?              | source identity, crop/context, scale or state, caption and rights                            | presenting a decorative or synthetic image as evidence         |
| Architecture          | What is inside the system boundary, and how do components cooperate?                  | boundary, components, containment, data/control flows, responsibilities                      | invented components, deployment counts, or dependencies        |
| Method/mechanism      | What operations transform the input into the output?                                  | input/output, ordered steps, intermediate state, branches/loops, stable labels               | hiding necessary steps or changing real order                  |
| Comparison/evolution  | What differs between alternatives, before/after states, or time points?               | matched grammar, comparison axis, conditions, explicit changed elements                      | changing multiple variables or implying an unsupported verdict |
| Concept/scope         | What abstraction, taxonomy, family, or benchmark scope should I understand?           | consistent categories, inclusion boundary, examples, labels and limits                       | mixing levels or implying exhaustive coverage                  |
| Experiment plot       | What numerical comparison, trend, distribution, relationship, or uncertainty matters? | axes, units, scale, baseline, sample/condition, uncertainty and missing-data treatment       | misleading scale, hidden failures, fabricated errors           |
| Interactive/animation | What parameter, threshold, counterfactual, or real-time change needs exploration?     | default static conclusion, controls, model/data source, units, reset and accessible fallback | making the conclusion depend on hover, playback, or color      |

## Layout choices

- Use a pipeline for one ordered path, lanes for parallel actors or methods, bands for phases or
  layers, panels for matched alternatives, a grid for categories/examples, a hub for one coordinator,
  and an inset for one expanded detail.
- Use a request path or DAG only when the actual relation is a path or graph; do not force a chain onto
  parallel or cyclic behavior.
- Repeat the same internal grammar in comparison panels. Change only the element that the argument
  compares unless the source explicitly requires more changes.
- Put legends and auxiliary results in a compact strip or next to the code they explain. Direct labels
  are preferable when there are only one or two categories.
