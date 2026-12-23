import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';

export const ActivityHost = createContext<HTMLDivElement | null>(null);
export const ExplorerHost = createContext<React.RefCallback<HTMLDivElement> | null>(null);
export const VerticalTabs = createContext(false);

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
