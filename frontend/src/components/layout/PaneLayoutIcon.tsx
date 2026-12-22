export default function PaneLayoutIcon({
  columns,
  rows,
  wideTop = false,
}: {
  columns: number;
  rows: number;
  wideTop?: boolean;
}) {
  return (
    <span
      className="pane-layout-icon"
      aria-hidden="true"
      style={{
        gridTemplateColumns: `repeat(${columns},1fr)`,
        gridTemplateRows: `repeat(${rows},1fr)`,
      }}
    >
      {Array.from({ length: columns * rows - (wideTop ? 1 : 0) }, (_, index) => (
        <i key={index} style={wideTop && !index ? { gridColumn: '1 / -1' } : undefined} />
      ))}
    </span>
  );
}
