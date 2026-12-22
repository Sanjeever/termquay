import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { statusLabel } from '../i18n/status';
import { eventError, errorMessage } from '../lib/errors.ts';
import { t as translate } from '../i18n/index.ts';
import { lazy, Suspense } from 'react';
import { Button } from '../components/ui';
import Icon from '../components/Icon';
const TransferPanel = lazy(() => import('../features/files/TransferPanel'));
export default function workbenchFeedback(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const {
    workspaces,
    active,
    catalog,
    setConnectionDiagnosticsOpen,
    dialog,
    settings,
    transfersOpen,
    setTransfersOpen,
    filesTransfersOpen,
    setFilesTransfersOpen,
    transferReveal,
    transferHeight,
    setTransferHeight,
    transfers,
    filesOpen,
    current,
    select,
  } = state;
  const { attempt } = lifecycle;
  const { openSaved } = connections;
  const transferPanel = (
    <Suspense fallback={<div role="status">{translate('common:loadingTransfers')}</div>}>
      {(filesOpen ? filesTransfersOpen : transfersOpen) && (
        <TransferPanel
          tasks={transfers}
          reveal={transferReveal}
          height={transferHeight}
          onHeight={setTransferHeight}
          onClose={() => (filesOpen ? setFilesTransfersOpen(false) : setTransfersOpen(false))}
          onLocate={(workspace, directory) => {
            const target = workspaces.find((item) => item.sessionID === workspace);
            if (target) {
              select(target.id);
              target.ssh?.current?.locateDirectory(directory);
            }
          }}
          workspaces={workspaces
            .filter((workspace) => workspace.sessionID && workspace.state === 'connected')
            .map((workspace) => ({
              id: workspace.sessionID!,
              name: workspace.name,
              target: `${workspace.connection?.username}@${workspace.connection?.host?.includes(':') ? '[' + workspace.connection.host + ']' : workspace.connection?.host}:${workspace.connection?.port}`,
            }))}
        />
      )}
    </Suspense>
  );
  const attemptError = errorMessage(eventError(attempt));
  const savedAttempt = attempt.connectionID
    ? catalog?.connections.find((connection) => connection.id === attempt.connectionID)
    : undefined;
  const showCatalogAttempt = !settings && active === '' && !attempt.workspaceID && !!savedAttempt;
  const attemptWorkspace = !settings && active === attempt.workspaceID ? active : '';
  const lastAttemptStep = attempt.steps[attempt.steps.length - 1];
  const showAttemptError = attemptError && !(attemptWorkspace && current?.rdp);
  const attemptFeedback = !dialog && (attempt.busy || showAttemptError) && (
    <div className="connection-attempt">
      <span className={attemptError ? 'error' : ''} role={attemptError ? 'alert' : 'status'}>
        <span className="connection-attempt-target">{attempt.target} · </span>
        {attemptError ||
          statusLabel(lastAttemptStep?.stage_code, lastAttemptStep?.stage) ||
          translate('common:connecting2')}
      </span>
      <div className="button-row">
        {!!attempt.steps.length && (
          <Button size="sm" variant="light" onPress={() => setConnectionDiagnosticsOpen(true)}>
            {translate('common:connectionDiagnostics')}
          </Button>
        )}
        {attempt.busy ? (
          <Button size="sm" variant="light" onPress={attempt.cancel}>
            {translate('common:cancelConnection')}
          </Button>
        ) : (
          <>
            {savedAttempt?.protocol === 'ssh' && !attempt.workspaceID && (
              <Button size="sm" variant="light" onPress={() => openSaved(savedAttempt, true)}>
                {translate('connections:retry')}
              </Button>
            )}
            <button
              className="icon-button"
              aria-label={translate('common:dismissConnectionError')}
              onClick={attempt.clearError}
            >
              <Icon name="close" />
            </button>
          </>
        )}
      </div>
    </div>
  );
  return { transferPanel, showCatalogAttempt, attemptWorkspace, attemptFeedback };
}
