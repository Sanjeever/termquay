import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { Button } from '../../components/ui';
import Tooltip from '../../components/Tooltip';
import KeyboardSettings from './KeyboardSettings';
import RecoverySettings from './RecoverySettings';
import AppearanceSettings from './AppearanceSettings';
import type useDraftRecovery from '../workspaces/useDraftRecovery';
import type { Shortcuts } from '../../lib/shortcuts';
import type useAutomaticBackup from './useAutomaticBackup';
import type useUpdates from './useUpdates';
import type { Connection } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import Icon from '../../components/Icon';
import SettingsNavigation from './SettingsNavigation';

const CLISettings = lazy(() => import('./CLISettings'));
const AISettings = lazy(() => import('./AISettings'));
const BackupSettings = lazy(() => import('./BackupSettings'));
const SnippetSettings = lazy(() => import('./SnippetSettings'));
const TrustSettings = lazy(() => import('./TrustSettings'));
const CredentialSettings = lazy(() => import('./CredentialSettings'));
const AboutSettings = lazy(() => import('./AboutSettings'));
const StorageSettings = lazy(() => import('./StorageSettings'));

export default function SettingsView({
  fontSize,
  onFontSize,
  onRestore,
  onClose,
  shortcuts,
  onShortcuts,
  shortcutError,
  recovery,
  automaticBackup,
  updates,
  onRestart,
  activeWorkspaces,
  activeTransfers,
  section,
  onSectionChange: setSection,
  onDemo,
  demoDisabled,
  connections,
  onEditConnection,
}: {
  fontSize: number;
  onFontSize(value: number): void;
  onRestore(): void;
  onClose(): void;
  shortcuts: Shortcuts;
  onShortcuts(value: Shortcuts): void;
  shortcutError: string;
  recovery: ReturnType<typeof useDraftRecovery>;
  automaticBackup: ReturnType<typeof useAutomaticBackup>;
  updates: ReturnType<typeof useUpdates>;
  onRestart(): void;
  activeWorkspaces: number;
  activeTransfers: number;
  section: string;
  onSectionChange(section: string): void;
  onDemo(): void;
  demoDisabled: boolean;
  connections: Connection[];
  onEditConnection(id: string): void;
}) {
  useTranslation();
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [section]);
  return (
    <section className="settings-view" aria-label={translate('settings:settings')}>
      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-header">
            <Tooltip content={translate('settings:backToWorkspace')}>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={translate('settings:backToWorkspace')}
                onPress={onClose}
              >
                <Icon name="back" width="16" />
              </Button>
            </Tooltip>
            <h1>{translate('settings:settings')}</h1>
          </div>
          <SettingsNavigation section={section} onSelect={setSection} />
        </aside>
        <div className="settings-content" ref={content}>
          <Suspense
            fallback={
              <div className="view-loading" role="status">
                {translate('settings:loading')}
              </div>
            }
          >
            {(section === 'appearance' || section === 'terminal') && (
              <AppearanceSettings
                key={section}
                section={section}
                fontSize={fontSize}
                onFontSize={onFontSize}
                onDemo={onDemo}
                demoDisabled={demoDisabled}
              />
            )}
            {section === 'backup' && (
              <BackupSettings
                onRestore={onRestore}
                automaticBackup={automaticBackup}
                connections={connections}
                onEditConnection={onEditConnection}
              />
            )}
            {section === 'keyboard' && (
              <KeyboardSettings values={shortcuts} onChange={onShortcuts} error={shortcutError} />
            )}
            {section === 'snippets' && <SnippetSettings />}
            {section === 'recovery' && <RecoverySettings recovery={recovery} />}
            {section === 'trust' && <TrustSettings />}
            {section === 'cli' && <CLISettings />}
            {section === 'ai' && <AISettings />}
            {section === 'credentials' && (
              <>
                <StorageSettings />
                <CredentialSettings onChanged={onRestore} />
              </>
            )}
            {section === 'about' && (
              <AboutSettings
                updates={updates}
                onRestart={onRestart}
                activeWorkspaces={activeWorkspaces}
                activeTransfers={activeTransfers}
              />
            )}
          </Suspense>
        </div>
      </div>
    </section>
  );
}
