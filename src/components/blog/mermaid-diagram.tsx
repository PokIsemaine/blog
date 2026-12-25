type Props = {
  svg: string;
};

export function MermaidDiagram({ svg }: Props) {
  return (
    <div
      className="mermaid-diagram"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
