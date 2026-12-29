import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';
import type useSSHFiles from './useSSHFiles';

import { t as translate } from '../../i18n/index.ts';
import { lazy, Suspense } from 'react';
import MonitorPanel from '../monitor/MonitorPanel';
import ResizeHandle from '../../components/layout/ResizeHandle';
import TunnelPanel from '../tunnels/TunnelPanel';
const AIPanel = lazy(() => import('../ai/AIPanel'));
export default function SSHSidePanels({
  workspace,
  docks,
  files,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  docks: ReturnType<typeof useSSHDocks>;
  files: ReturnType<typeof useSSHFiles>;
}) {
  const {
    sessionID,
    connectionID,
    target,
    state,
    visible,
    drafts,
    setDirectoryRequest,
    monitorToggle,
  } = workspace;
  const {
    setTunnelCount,
    filesWidth,
    aiSettings,
    aiVisited,
    aiReferences,
    setAIReferences,
    aiWidth,
    setAIWidth,
    narrow,
    leftShown,
    tunnelsShown,
    aiShown,
    monitorShown,
    showFiles,
    toggleMonitor,
    closeAI,
    closeTunnels,
    queueAIReference,
  } = docks;
  const { reviewAgentEdit, openTerminalFile } = files;

  return (
    <>
      <TunnelPanel
        id={sessionID}
        connectionID={connectionID}
        target={target}
        visible={visible && tunnelsShown}
        onClose={closeTunnels}
        onCountChange={setTunnelCount}
      />
      <MonitorPanel
        id={sessionID}
        connected={state === 'connected'}
        remote={workspace.remote}
        target={target}
        visible={visible && monitorShown}
        showSummary={visible && !monitorShown}
        onShow={toggleMonitor}
        leadingDockWidth={leftShown && !narrow ? filesWidth : 0}
        onDirectory={(path) => {
          showFiles();
          setDirectoryRequest((previous) => ({
            path,
            sequence: (previous?.sequence || 0) + 1,
            locate: true,
          }));
        }}
        onFile={(path) => openTerminalFile(path, 1)}
        onClose={() => {
          toggleMonitor();
          monitorToggle.current?.focus();
        }}
      />
      {aiShown && !narrow && (
        <ResizeHandle
          label={translate('files:aIPanelWidth')}
          value={aiWidth}
          min={300}
          max={600}
          reverse
          onChange={setAIWidth}
        />
      )}
      {aiSettings.settings?.enabled && aiVisited && (
        <div
          className="ai-dock"
          data-workspace-panel="ai"
          tabIndex={-1}
          hidden={!aiShown}
          style={{ width: aiWidth }}
        >
          <Suspense
            fallback={
              <div className="view-loading" role="status">
                {translate('files:loading')}
              </div>
            }
          >
            <AIPanel
              key={sessionID}
              workspace={sessionID}
              visible={visible && aiShown && state === 'connected'}
              configRevision={aiSettings.revision}
              references={aiReferences}
              drafts={drafts}
              onAttach={queueAIReference}
              onReview={reviewAgentEdit}
              onRemoveReference={(index) =>
                setAIReferences((previous) => previous.filter((_, i) => i !== index))
              }
              onReferencesSent={(sent) =>
                setAIReferences((previous) =>
                  previous.filter((reference) => !sent.includes(reference)),
                )
              }
              onClose={closeAI}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}
