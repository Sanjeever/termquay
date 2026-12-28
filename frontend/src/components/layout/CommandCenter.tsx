import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { Kbd } from '../ui/kbd';
import { useTranslation } from 'react-i18next';
import Tooltip from '../Tooltip';
import { useState } from 'react';

export function useLocationHistory(
  active: string,
  available: string[],
  select: (id: string) => void,
) {
  const [history, setHistory] = useState({ items: [active], index: 0 });
  if (history.items[history.index] !== active) {
    const items = [...history.items.slice(0, history.index + 1), active].slice(-64);
    setHistory({ items, index: items.length - 1 });
  }
  function direction(delta: number) {
    for (let i = history.index + delta; i >= 0 && i < history.items.length; i += delta) {
      const id = history.items[i];
      if (id !== active && available.includes(id))
        return () => {
          setHistory({ ...history, index: i });
          select(id);
        };
    }
  }
  return { back: direction(-1), forward: direction(1) };
}

export default function CommandCenter({
  title,
  onOpen,
  shortcut,
  back,
  forward,
}: {
  title: string;
  onOpen(): void;
  shortcut?: string;
  back?: () => void;
  forward?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="command-center">
      {(
        [
          [ArrowLeft, t('previousLocation'), back],
          [ArrowRight, t('nextLocation'), forward],
        ] as const
      ).map(([Glyph, label, run], index) => (
        <button
          key={index}
          className="icon-button"
          type="button"
          disabled={!run}
          aria-label={label}
          title={label}
          onClick={run}
        >
          <Glyph size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      ))}
      <Tooltip content={[t('commandSearch2'), shortcut].filter(Boolean).join(' · ')}>
        <button
          type="button"
          className="command-center__input"
          aria-label={t('commandSearch2')}
          onClick={onOpen}
        >
          <Search size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{title}</span>
          {shortcut && <Kbd>{shortcut}</Kbd>}
        </button>
      </Tooltip>
    </div>
  );
}
