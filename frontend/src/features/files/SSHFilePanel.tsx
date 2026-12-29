import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';
import type { SSHWorkspaceProps } from './SSHWorkspace';
import SSHLeftTools from './SSHLeftTools';

import { t as translate } from '../../i18n/index.ts';
import FileBrowser from './FileBrowser';
import ResizeHandle from '../../components/layout/ResizeHandle';
import { ExplorerWorkspaces, TransferSummary } from '../../components/layout/WorkbenchSlots';

export default function SSHFilePanel({
  workspace,
  files,
  docks,
  panes,
  tabActions,
  snippets,
  connectionHost,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  docks: ReturnType<typeof useSSHDocks>;
  panes: ReturnType<typeof useSSHPanes>;
  tabActions: ReturnType<typeof useSSHTabs>;
  snippets: SSHWorkspaceProps['snippetActions'];
  connectionHost: SSHWorkspaceProps['connectionHost'];
}) {
  const {
    sessionID,
    connectionID,
    initialLayout,
    visible,
    browseOnly,
    changingMode,
    singleClickPreview,
    setSingleClickPreview,
    setPreviewPath,
    setDirectory,
    followDirectory,
    setFollowDirectory,
    directoryRequest,
    terminalHandles,
    filesToggle,
  } = workspace;
  const { toggleBrowseOnly, locateInTerminal, openTerminalFile, open, preview } = files;
  const { filesWidth, setFilesWidth, narrow, filePathInput, filesShown, leftShown, closeLeft } =
    docks;
  const { active, activeTerminal, directoryFollowStatus } = panes;

  return (
    <>
      <div
        className="file-dock"
        data-workspace-panel="files"
        tabIndex={-1}
        hidden={!leftShown}
        data-active-tool={docks.activeTool}
        style={{ width: filesWidth }}
      >
        {visible && leftShown && <ExplorerWorkspaces />}
        {visible && docks.activeTool === 'connections' && (
          <div className="ssh-connections" ref={connectionHost} />
        )}
        <SSHLeftTools
          key={sessionID}
          workspace={workspace}
          files={files}
          docks={docks}
          panes={panes}
          tabActions={tabActions}
          snippets={snippets}
        />
        <FileBrowser
          quickFiles={workspace.quickFiles}
          pathInputRef={filePathInput}
          readOnly={browseOnly}
          onToggleReadOnly={() => void toggleBrowseOnly()}
          changingMode={changingMode}
          id={sessionID}
          connectionID={connectionID}
          initialDirectory={initialLayout?.directory}
          onDirectory={setDirectory}
          directoryRequest={directoryRequest}
          followDirectory={followDirectory}
          onFollowDirectory={() => setFollowDirectory((value) => !value)}
          onBrowseDirectory={() => setFollowDirectory(false)}
          directoryFollowStatus={directoryFollowStatus}
          onEnableDirectoryReporting={
            activeTerminal && workspace.shellFor(active) !== 'cmd'
              ? () => terminalHandles.current.get(active)?.action('directoryReporting')
              : undefined
          }
          onTerminalDirectory={locateInTerminal}
          visible={visible && filesShown}
          onOpen={open}
          previewOnClick={singleClickPreview}
          onTogglePreview={() => {
            setSingleClickPreview((value) => !value);
            setPreviewPath('');
          }}
          onPreview={preview}
          onOpenFile={openTerminalFile}
          onClose={() => {
            closeLeft();
            filesToggle.current?.focus();
          }}
        />
        {visible && filesShown && (
          <TransferSummary.Consumer>{(summary) => summary}</TransferSummary.Consumer>
        )}
      </div>
      {leftShown && !narrow && (
        <ResizeHandle
          label={translate('files:filePanelWidth')}
          value={filesWidth}
          min={200}
          max={420}
          onChange={setFilesWidth}
        />
      )}
    </>
  );
}
