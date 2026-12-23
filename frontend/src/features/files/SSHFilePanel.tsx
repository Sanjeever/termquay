import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';

import { t as translate } from '../../i18n/index.ts';
import FileBrowser from './FileBrowser';
import ResizeHandle from '../../components/layout/ResizeHandle';
import { ExplorerWorkspaces } from '../../components/layout/WorkbenchSlots';

export default function SSHFilePanel({
  workspace,
  files,
  docks,
  panes,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  docks: ReturnType<typeof useSSHDocks>;
  panes: ReturnType<typeof useSSHPanes>;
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
  const { filesWidth, setFilesWidth, narrow, filePathInput, filesShown, toggleFiles } = docks;
  const { active, activeTerminal, directoryFollowStatus } = panes;

  return (
    <>
      <div
        className="file-dock"
        data-workspace-panel="files"
        tabIndex={-1}
        hidden={!filesShown}
        style={{ width: filesWidth }}
      >
        {visible && filesShown && <ExplorerWorkspaces />}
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
            activeTerminal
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
            toggleFiles();
            filesToggle.current?.focus();
          }}
        />
      </div>
      {filesShown && !narrow && (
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
