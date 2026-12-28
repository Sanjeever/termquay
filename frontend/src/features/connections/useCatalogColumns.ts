import { useState, type CSSProperties } from 'react';

export const catalogColumns = [
  { id: 'name', label: 'connections:name', width: 130, weight: 1.05 },
  { id: 'address', label: 'connections:address', width: 146, weight: 1 },
  { id: 'port', label: 'connections:port', width: 52, weight: 0 },
  { id: 'username', label: 'connections:username', width: 64, weight: 0.55 },
  { id: 'protocol', label: 'connections:protocol', width: 68, weight: 0 },
  { id: 'status', label: 'connections:workspaceStatus', width: 104, weight: 0 },
] as const;

type ColumnID = (typeof catalogColumns)[number]['id'];
type ColumnSettings = Partial<Record<ColumnID, { hidden?: boolean; width?: number }>>;
const columnSettingsKey = 'termquay.catalog.columns.v1';

function readColumnSettings(): ColumnSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(columnSettingsKey) || '{}');
    const settings: ColumnSettings = { username: { hidden: true } };
    for (const column of catalogColumns) {
      const entry = saved?.[column.id];
      if (!entry) continue;
      const width = entry.width;
      settings[column.id] = {
        hidden: column.id !== 'name' && entry.hidden === true,
        width: Number.isInteger(width) && width >= column.width && width <= 360 ? width : undefined,
      };
    }
    return settings;
  } catch {
    return {};
  }
}
export default function useCatalogColumns({ demo }: { demo: boolean }) {
  const [columns, setColumns] = useState<ColumnSettings>(() =>
    demo ? { username: { hidden: true } } : readColumnSettings(),
  );
  const shownColumns = catalogColumns.filter(({ id }) => !columns[id]?.hidden);
  const columnStyle = {
    '--catalog-grid': [
      '18px',
      ...shownColumns.map(({ id, width, weight }) => {
        const customWidth = columns[id]?.width;
        return customWidth
          ? `${customWidth}px`
          : weight
            ? `minmax(${width}px, ${weight}fr)`
            : `${width}px`;
      }),
    ].join(' '),
    '--catalog-min-width': `${
      18 +
      shownColumns.length * 10 +
      18 +
      90 +
      104 +
      12 +
      shownColumns.reduce((total, column) => total + (columns[column.id]?.width ?? column.width), 0)
    }px`,
  } as CSSProperties;
  function updateColumns(next: ColumnSettings) {
    if (!next.username) next = { ...next, username: { hidden: true } };
    setColumns(next);
    if (!demo) localStorage.setItem(columnSettingsKey, JSON.stringify(next));
  }
  return { columns, shownColumns, columnStyle, updateColumns };
}
