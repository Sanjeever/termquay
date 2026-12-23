import type useDemoWorkbench from './useDemoWorkbench';

import { t as translate } from '../../src/i18n/index.ts';
import { FileTerminal } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Button, DropdownItem, DropdownMenu, DropdownTrigger } from '../../src/components/ui';
import { Dropdown } from '../../src/components/Popover';
import Tooltip from '../../src/components/Tooltip';
import ResizeHandle from '../../src/components/layout/ResizeHandle';
import WorkspaceToolbar from '../../src/components/layout/WorkspaceToolbar';
import { ExplorerWorkspaces } from '../../src/components/layout/WorkbenchSlots';
import Icon from '../../src/components/Icon';
import FileBrowser from '../../src/features/files/FileBrowser';
import WorkspacePanes from '../../src/features/files/WorkspacePanes';
import type { EditorFormat } from '../../src/features/files/editorFormat';
import MonitorPanel from '../../src/features/monitor/MonitorPanel';
import TerminalView from '../../src/features/terminal/TerminalView';
import { demoDirectories, demoSamples, demoTerminal } from './data';
const CodeEditor = lazy(() => import('../../src/features/files/CodeEditor'));
export default function DemoSSHWorkspace({
  model,
}: {
  model: ReturnType<typeof useDemoWorkbench>;
}) {
  const {
    scene,
    onScene,
    active,
    files,
    terminalOpen,
    documents,
    setDocuments,
    selected,
    setSelected,
    split,
    setSplit,
    ratio,
    setRatio,
    activePane,
    setActivePane,
    setFilesOpen,
    filesWidth,
    setFilesWidth,
    setMonitorOpen,
    focus,
    setFocus,
    fontSize,
    narrow,
    narrowPanel,
    setNarrowPanel,
    terminal,
    current,
    visible,
    filesShown,
    monitorShown,
    paneFor,
    shown,
    dirty,
    openFile,
    toggleFiles,
    toggleMonitor,
    tabs,
    pairFileAndTerminal,
    paneTabs,
  } = model;
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);

  return (
    <>
      <div className="ssh-workspace" hidden={!visible}>
        <WorkspaceToolbar
          visible={visible}
          files={{
            id: 'files',
            label: translate('demo:files'),
            icon: 'files',
            active: filesShown,
            onClick: toggleFiles,
          }}
          monitor={{
            id: 'monitor',
            label: translate('demo:monitoring'),
            icon: 'monitor',
            active: monitorShown,
            onClick: toggleMonitor,
          }}
          tabs={
            split ? (
              <span className="pane-location">
                <Icon name={selected[activePane] === 'terminal' ? 'terminal' : 'files'} />
                <span>
                  {selected[activePane] === 'terminal' ? current?.name : selected[activePane]}
                </span>
              </span>
            ) : (
              paneTabs(0)
            )
          }
        >
          <div className="ssh-terminal-actions" ref={setToolbar} />
          <Tooltip content={translate('files:pairFileAndTerminal')}>
            <button
              className="icon-button"
              aria-label={translate('files:pairFileAndTerminal')}
              onClick={pairFileAndTerminal}
            >
              <FileTerminal size={16} />
            </button>
          </Tooltip>
          <Dropdown>
            <DropdownTrigger>
              <button className="icon-button" aria-label={translate('demo:paneLayout')}>
                <Icon name="sidebar" width="16" />
              </button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('demo:paneActions')}
              onAction={(key) => {
                if (key === 'split') pairFileAndTerminal();
                else {
                  setSplit(false);
                  setSelected([selected[activePane], '']);
                  setActivePane(0);
                }
              }}
            >
              <DropdownItem key="split">{translate('demo:splitHorizontally')}</DropdownItem>
              <DropdownItem key="merge">{translate('demo:mergePanes')}</DropdownItem>
            </DropdownMenu>
          </Dropdown>
          <button
            className="icon-button"
            aria-label={translate('demo:focusMode')}
            aria-pressed={focus}
            onClick={() => setFocus((value) => !value)}
          >
            <Icon name="focus" width="16" />
          </button>
        </WorkspaceToolbar>
        <div className="ssh-panels">
          {narrow && narrowPanel && (
            <button
              className="panel-scrim"
              aria-label={translate('demo:closeAuxiliaryPanel')}
              onClick={() => setNarrowPanel(null)}
            />
          )}
          <div className="file-dock" hidden={!filesShown} style={{ width: filesWidth }}>
            {visible && filesShown && <ExplorerWorkspaces />}
            <FileBrowser
              id="demo-files"
              connectionID=""
              visible={visible && filesShown}
              initialDirectory="/srv/termquay/config"
              demoDirectories={demoDirectories}
              onOpen={openFile}
              onClose={() => {
                if (narrow) setNarrowPanel(null);
                else setFilesOpen(false);
              }}
            />
          </div>
          {filesShown && !narrow && (
            <ResizeHandle
              label={translate('demo:filePanelWidth')}
              value={filesWidth}
              min={200}
              max={420}
              onChange={setFilesWidth}
            />
          )}
          <div className="ssh-center">
            {!tabs.length && (
              <div className="workspace-empty">
                <Button size="sm" variant="light" onPress={() => onScene(scene)}>
                  {translate('demo:restoreDemoScene')}
                </Button>
              </div>
            )}
            <WorkspacePanes
              split={split}
              maximized={false}
              ratio={ratio}
              onRatio={setRatio}
              tabHeight={split ? 34 : 0}
            >
              {split && [0, 1].map(paneTabs)}
              {terminalOpen && (
                <div
                  className="terminal-tab"
                  hidden={!shown('terminal')}
                  style={{ gridColumn: split ? 3 : 1, gridRow: 2 }}
                  onFocusCapture={() => setActivePane(paneFor('terminal'))}
                >
                  <TerminalView
                    ref={terminal}
                    toolbarHost={toolbar}
                    showTools={!!toolbar && shown('terminal')}
                    id={`demo-terminal-${active}`}
                    workspace="demo"
                    demoOutput={
                      current
                        ? demoTerminal
                            .split('deploy@app-01')
                            .join(`${current.username}@${current.host.split('.')[0]}`)
                        : demoTerminal
                    }
                    visible={visible && shown('terminal')}
                    fontSize={fontSize}
                    onSnippets={() => {}}
                  />
                </div>
              )}
              {files.map((path) => (
                <div
                  className="editor-tab"
                  key={path}
                  hidden={!shown(path)}
                  style={{ gridColumn: paneFor(path) === 0 ? 1 : 3, gridRow: 2 }}
                  onFocusCapture={() => setActivePane(paneFor(path))}
                >
                  <Suspense
                    fallback={
                      <div className="view-loading" role="status">
                        {translate('demo:loadingEditor')}
                      </div>
                    }
                  >
                    <CodeEditor
                      demo
                      path={path}
                      content={documents[path].content}
                      format={documents[path].format}
                      visible={visible && shown(path)}
                      dirty={dirty(path)}
                      saving={false}
                      reloadEpoch={documents[path].epoch}
                      onChange={(content, format) =>
                        setDocuments((previous) => ({
                          ...previous,
                          [path]: { ...previous[path], content, format },
                        }))
                      }
                      onSave={() =>
                        setDocuments((previous) => ({
                          ...previous,
                          [path]: {
                            ...previous[path],
                            saved: previous[path].content,
                            savedFormat: JSON.stringify(previous[path].format),
                          },
                        }))
                      }
                      onReload={() =>
                        setDocuments((previous) => ({
                          ...previous,
                          [path]: {
                            ...previous[path],
                            content: previous[path].saved,
                            format: JSON.parse(previous[path].savedFormat) as EditorFormat,
                            epoch: previous[path].epoch + 1,
                          },
                        }))
                      }
                      onDownload={() => {}}
                    />
                  </Suspense>
                </div>
              ))}
            </WorkspacePanes>
          </div>
          <MonitorPanel
            id="demo-monitor"
            visible={visible && monitorShown}
            leadingDockWidth={filesShown && !narrow ? filesWidth : 0}
            demoSamples={demoSamples}
            onClose={() => {
              if (narrow) setNarrowPanel(null);
              else setMonitorOpen(false);
            }}
          />
        </div>
      </div>
    </>
  );
}
