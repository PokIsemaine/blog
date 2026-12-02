import { fromMarkdown } from "mdast-util-from-markdown";

export type ReviewStatus = "accept" | "reject" | "incomplete" | "skipped";

export function readReviewStatus(markdown: string): ReviewStatus {
  const declarations: string[] = [];
  const ranges = fromMarkdown(markdown).children.flatMap((node) =>
    node.type === "paragraph"
      ? node.children.flatMap((child) => {
          const start = child.position?.start.offset;
          const end = child.position?.end.offset;
          return child.type === "text" &&
            start !== undefined &&
            end !== undefined
            ? [{ start, end }]
            : [];
        })
      : [],
  );
  for (const match of markdown.matchAll(/^Review-Status:[^\r\n]*/gm)) {
    if (
      ranges.some(
        ({ start, end }) =>
          start <= match.index && end >= match.index + match[0].length,
      )
    )
      declarations.push(match[0].trimEnd());
  }
  if (
    declarations.length !== 1 ||
    !/^Review-Status: (accept|reject|incomplete|skipped)$/.test(declarations[0])
  )
    throw new Error("Expected one standalone Review-Status declaration");
  return declarations[0].slice("Review-Status: ".length) as ReviewStatus;
}

export function renderReviewTemplate(
  template: string,
  fields: {
    status: ReviewStatus;
    revision: string;
    scope: string;
    core: string;
    flow: string;
    prohibitions: string;
    recommendations: string;
    limitations: string;
  },
) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in fields))
      throw new Error(`Unknown review template field: ${key}`);
    return fields[key as keyof typeof fields];
  });
}
