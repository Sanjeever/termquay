import i18n from '../src/i18n';
import enDemo from '../src/i18n/locales/en/demo.json';
import zhDemo from '../src/i18n/locales/zh-CN/demo.json';
import { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import { AppearanceProvider } from '../src/features/settings/AppearanceProvider';
import { appearanceKey, defaultAppearance } from '../src/features/settings/appearance';
import MonitorPanel from '../src/features/monitor/MonitorPanel';
import TunnelPanel from '../src/features/tunnels/TunnelPanel';
import DockerWorkspace from '../src/features/docker/DockerWorkspace';
import CodeEditor from '../src/features/files/CodeEditor';
import FileBrowser from '../src/features/files/FileBrowser';
import SSHWorkspace from '../src/features/files/SSHWorkspace';
import AISettings from '../src/features/settings/AISettings';
import WorkspaceToolbar from '../src/components/layout/WorkspaceToolbar';
import DemoWorkbench from './demo/DemoWorkbench';
import { defaultShortcuts } from '../src/lib/shortcuts';
import { demoDirectories, demoSamples } from './demo/data';
import '../src/style.css';

i18n.addResourceBundle('en', 'demo', enDemo);
i18n.addResourceBundle('zh-CN', 'demo', zhDemo);

const parameters = new URLSearchParams(location.search);
const demoScene = parameters.get('scene');
function openAISettings() {
  location.search = '?scene=agent-settings';
}
if (demoScene === 'ssh') {
  Reflect.get(window, '_wails').streamFactory = (name: string) => {
    const socket = new WebSocket(`ws://${location.host}/ssh-fixture/${name}`);
    socket.binaryType = 'arraybuffer';
    return socket;
  };
}
localStorage.setItem(
  appearanceKey,
  JSON.stringify({
    ...defaultAppearance,
    language: parameters.get('language') === 'zh-CN' ? 'zh-CN' : 'en',
    theme: parameters.get('theme') === 'dark' ? 'dark' : 'light',
  }),
);

function Fixture() {
  const { i18n } = useTranslation();
  const [monitor, setMonitor] = useState(true);
  const [tunnels, setTunnels] = useState(false);
  const [editor, setEditor] = useState(false);
  const [content, setContent] = useState('original');
  const [saved, setSaved] = useState('original');
  const [fileTree, setFileTree] = useState(false);
  return (
    <main className="app-shell">
      <div className="button-row">
        <button onClick={() => void i18n.changeLanguage('zh-CN')}>Chinese</button>
        <button onClick={() => void i18n.changeLanguage('en')}>English</button>
        <button onClick={() => setTunnels(!tunnels)}>Port forwarding</button>
        <button onClick={() => setFileTree(!fileTree)}>File tree</button>
        <button
          onClick={() => {
            setEditor(true);
          }}
        >
          Configuration editor
        </button>
      </div>
      {editor && (
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0 }}>
          <CodeEditor
            path="/tmp/config"
            content={content}
            format={{ encoding: 'UTF-8', line_ending: 'LF', bom: false }}
            visible
            dirty={content !== saved}
            saving={false}
            onChange={setContent}
            onSave={() => setSaved(content)}
            onReload={() => {}}
            onDownload={() => {}}
          />
        </div>
      )}
      <div className="ssh-workspace" hidden={editor}>
        <WorkspaceToolbar
          files={{
            id: 'files',
            icon: 'files',
            label: i18n.t('files:files'),
            active: fileTree,
            onClick: () => setFileTree(!fileTree),
          }}
          monitor={{
            id: 'monitor',
            icon: 'monitor',
            label: i18n.t('files:monitoring'),
            active: monitor,
            onClick: () => setMonitor(!monitor),
          }}
          tabs={null}
        >
          <span className="session-target">deploy@long-application-host.example.invalid:22</span>
        </WorkspaceToolbar>
        {tunnels && (
          <TunnelPanel
            id="fixture"
            connectionID=""
            target="deploy@jump.example.invalid:22"
            visible
          />
        )}
        <div className="ssh-panels">
          {fileTree && (
            <div className="file-dock" style={{ width: 300 }}>
              <FileBrowser
                id="fixture-files"
                connectionID=""
                visible
                initialDirectory="/srv/termquay/config"
                demoDirectories={demoDirectories}
                onOpen={async () => {}}
                onClose={() => setFileTree(false)}
              />
            </div>
          )}
          <div className="terminal-pane" style={{ flex: 1, minWidth: 0 }} />
          <MonitorPanel
            id="fixture"
            visible={monitor && !editor}
            demoSamples={parameters.get('monitor') === 'runtime' ? undefined : demoSamples}
            onClose={() => setMonitor(false)}
          />
        </div>
      </div>
    </main>
  );
}

function DockerFixture() {
  return (
    <main className="app-shell">
      <div className="workspace">
        <div className="workspace">
          <DockerWorkspace
            initialTarget={{ id: 'host-a', name: 'Staging', address: 'user@host.invalid:22' }}
            live
            open
            fontSize={14}
            onBack={() => {}}
            onDirectory={() => {}}
            onSocketSaved={() => {}}
            onError={(error) => {
              throw error;
            }}
          />
        </div>
      </div>
      <div className="workbench-status">
        <button className="session-tool">Transfer tasks</button>
      </div>
    </main>
  );
}

function SSHFixture() {
  const [sessionID, setSessionID] = useState('host-a');
  const [state, setState] = useState('connected');
  return (
    <main className="app-shell">
      <div className="button-row">
        <button onClick={() => setState('disconnected')}>Disconnect SSH</button>
        <button
          onClick={() => {
            setSessionID((value) => `${value}-next`);
            setState('connected');
          }}
        >
          Reconnect SSH
        </button>
      </div>
      <div className="workspace">
        <SSHWorkspace
          onAISettings={openAISettings}
          id="ssh-view"
          sessionID={sessionID}
          connectionID="connection-a"
          target="deploy@app.example.invalid:22"
          state={state}
          shortcuts={defaultShortcuts}
          visible
          automaticReconnect={false}
          busy={false}
          onDirtyChange={() => {}}
          onState={() => {}}
          onStateChange={() => {}}
          onReconnect={() => {}}
          onAutomaticReconnect={async () => ({ ok: false, retryable: false })}
          onCancelReconnect={() => {}}
          onSnippets={() => {}}
        />
      </div>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <AppearanceProvider>
    {demoScene === 'connections' || demoScene === 'editor' || demoScene === 'terminal' ? (
      <DemoWorkbench
        scene={demoScene}
        onScene={() => {}}
        onExit={() => {}}
        shortcuts={defaultShortcuts}
        fontSize={14}
      />
    ) : demoScene === 'agent-settings' ? (
      <AISettings />
    ) : demoScene === 'docker' ? (
      <DockerFixture />
    ) : demoScene === 'ssh' ? (
      <SSHFixture />
    ) : (
      <Fixture />
    )}
  </AppearanceProvider>,
);
