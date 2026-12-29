import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';

export const ActivityHost = createContext<HTMLDivElement | null>(null);
export const ExplorerHost = createContext<React.RefCallback<HTMLDivElement> | null>(null);
export const VerticalTabs = createContext(false);
export const MonitorHost = createContext<HTMLDivElement | null>(null);
export const TransferSummary = createContext<React.ReactNode>(null);

// Portal events follow the React tree, so both parts of the rail delegate here.
export function navigateActivity(event: React.KeyboardEvent<HTMLElement>) {
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return;
  const target = event.target;
  if (
    !(target instanceof HTMLButtonElement) ||
    !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
  )
    return;
  const group = target.closest('.activity-bar') ?? event.currentTarget;
  const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const index = buttons.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : (index + delta + buttons.length) % buttons.length;
  buttons[next].focus();
}

// Only the visible file dock owns the workspace list. Session contents never move.
export function ExplorerWorkspaces() {
  const host = useContext(ExplorerHost);
  const { t } = useTranslation();
  if (!host) return null;
  return (
    <div className="explorer-workspaces">
      <div className="explorer-heading">{t('workspaces2')}</div>
      <div ref={host} className="explorer-list" />
    </div>
  );
}
