import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useState, type ReactNode, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ActivityHost, ExplorerHost, VerticalTabs, navigateActivity } from './WorkbenchSlots';
import TitleBar from './TitleBar';
import ErrorNotice from '../ErrorNotice';

export default function Workbench({
  sidebarWidth,
  commandCenter,
  navigation,
  settingsAction,
  tabs,
  tools,
  settings,
  status,
  children,
}: {
  sidebarWidth?: number;
  commandCenter: ReactNode;
  navigation: ReactNode;
  settingsAction: ReactNode;
  tabs: ReactNode;
  tools: ReactNode;
  settings: boolean;
  status: ReactNode;
  children: ReactNode;
}) {
  useTranslation();
  const [windowError, setWindowError] = useMessageState('');
  const [activity, setActivity] = useState<HTMLDivElement | null>(null);
  const [explorer, setExplorer] = useState<HTMLDivElement | null>(null);
  return (
    <main className="app-shell">
      <TitleBar
        tabs={commandCenter}
        tools={
          <>
            {tools}
            {settingsAction}
          </>
        }
        onError={setWindowError}
      />
      <div className="workbench-layout">
        <nav
          className="activity-bar"
          aria-label={translate('common:activityBar')}
          hidden={settings}
          onKeyDown={navigateActivity}
        >
          {navigation}
          <div ref={setActivity} className="activity-host" />
        </nav>
        <div
          className="app-body"
          data-sidebar={!!sidebarWidth}
          style={
            { '--sidebar-width': sidebarWidth ? `${sidebarWidth}px` : undefined } as CSSProperties
          }
        >
          <section
            className="workspace-area"
            aria-label={settings ? translate('common:settings') : translate('common:workspaces2')}
          >
            {explorer ? (
              createPortal(<VerticalTabs.Provider value>{tabs}</VerticalTabs.Provider>, explorer)
            ) : (
              <div className="workspace-switcher">{tabs}</div>
            )}
            <ActivityHost.Provider value={activity}>
              <ExplorerHost.Provider value={setExplorer}>{children}</ExplorerHost.Provider>
            </ActivityHost.Provider>
          </section>
        </div>
      </div>
      <footer className="workbench-status">
        {status}
        <ErrorNotice message={windowError} onDismiss={() => setWindowError('')} />
      </footer>
    </main>
  );
}
