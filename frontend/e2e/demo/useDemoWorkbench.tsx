import { t as translate } from '../../src/i18n/index.ts';
import { message as uiMessage } from '../../src/i18n/messages.ts';
import { useMessageState } from '../../src/i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Events, System } from '@wailsio/runtime';
import { type WorkbenchCommand } from '../../src/components/CommandPalette';
import PaneTabs from '../../src/features/files/PaneTabs';
import type { EditorFormat } from '../../src/features/files/editorFormat';
import { type TerminalHandle } from '../../src/features/terminal/TerminalView';
import { useAppearance } from '../../src/features/settings/AppearanceProvider';
import { uiZoomLevels } from '../../src/features/settings/appearance';
import {
  eventShortcut,
  shortcutDefinitions,
  shortcutLabel,
  type Shortcuts,
} from '../../src/lib/shortcuts';
import type { Connection } from '../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { Entry } from '../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import { demoConnections, demoFiles } from './data';
import { demoScenes, type DemoScene } from './scenes';
const initialFiles = ['/srv/termquay/config/nginx.conf', '/srv/termquay/config/application.yaml'];
type Draft = {
  content: string;
  saved: string;
  format: EditorFormat;
  savedFormat: string;
  epoch: number;
};

export default function useDemoWorkbench({
  scene,
  onScene,
  onExit,
  shortcuts,
  fontSize: initialFontSize,
}: {
  scene: DemoScene;
  onScene(scene: DemoScene): void;
  onExit(): void;
  shortcuts: Shortcuts;
  fontSize: number;
}) {
  useTranslation();
  const [items, setItems] = useState([demoConnections[0], demoConnections[2]]);
  const [active, setActive] = useState(scene === 'connections' ? '' : demoConnections[0].id);
  const [files, setFiles] = useState(initialFiles);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [documents, setDocuments] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      Object.entries(demoFiles).map(([path, content]) => {
        const format: EditorFormat = { encoding: 'UTF-8', line_ending: 'LF', bom: false };
        return [
          path,
          { content, saved: content, format, savedFormat: JSON.stringify(format), epoch: 0 },
        ];
      }),
    ),
  );
  const [selected, setSelected] = useState<[string, string]>([
    scene === 'editor' ? initialFiles[0] : 'terminal',
    initialFiles[0],
  ]);
  const [split, setSplit] = useState(false);
  const [ratio, setRatio] = useState(50);
  const [activePane, setActivePane] = useState(0);
  const [sidebar, setSidebar] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(272);
  const [filesOpen, setFilesOpen] = useState(true);
  const [filesWidth, setFilesWidth] = useState(248);
  const [monitorOpen, setMonitorOpen] = useState(scene === 'terminal');
  const [focus, setFocus] = useState(false);
  const [settings, setSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'appearance' | 'terminal'>('appearance');
  const [fontSize, setFontSize] = useState(initialFontSize);
  const [palette, setPalette] = useState(false);
  const [error, setError] = useMessageState('');
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 1100px)').matches);
  const [narrowPanel, setNarrowPanel] = useState<'files' | 'monitor' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const terminal = useRef<TerminalHandle>(null);
  const { appearance, update } = useAppearance();
  const current = items.find((item) => item.id === active);
  const visible = !!current && !settings;
  const filesShown = !sidebar && !focus && filesOpen && (!narrow || narrowPanel === 'files');
  const monitorShown = !focus && monitorOpen && (!narrow || narrowPanel === 'monitor');
  const paneFor = (id: string) => (split && id === 'terminal' ? 1 : 0);
  const shown = (id: string) => selected[paneFor(id)] === id;
  const dirty = (path: string) =>
    documents[path].content !== documents[path].saved ||
    JSON.stringify(documents[path].format) !== documents[path].savedFormat;
  useEffect(() => {
    const media = matchMedia('(max-width: 1100px)');
    const resize = () => {
      setNarrow(media.matches);
      const expanded = root.current?.querySelector('.monitor-dock-expanded:not([hidden])');
      setNarrowPanel(media.matches && expanded ? 'monitor' : null);
    };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  function selectWorkspace(id: string) {
    setActive(id);
    setSettings(false);
  }
  function activate(id: string) {
    const pane = paneFor(id);
    setSelected((previous) => (pane === 0 ? [id, previous[1]] : [previous[0], id]));
    setActivePane(pane);
  }
  function open(connection: Connection) {
    if (connection.protocol !== 'ssh') return;
    setItems((previous) =>
      previous.some((item) => item.id === connection.id) ? previous : [...previous, connection],
    );
    selectWorkspace(connection.id);
  }
  function closeWorkspace(id = active) {
    setItems((previous) => previous.filter((item) => item.id !== id));
    if (active === id) setActive('');
  }
  function closeTab(id: string) {
    if (id === 'terminal') {
      setTerminalOpen(false);
      setSplit(false);
      setActivePane(0);
      setSelected([files[0] || '', '']);
      return;
    }
    const remaining = files.filter((path) => path !== id);
    setFiles(remaining);
    if (split && !remaining.length) {
      setSplit(false);
      setActivePane(0);
      setSelected([terminalOpen ? 'terminal' : '', '']);
      return;
    }
    setSelected((previous) => [
      previous[0] === id ? (!split && terminalOpen ? 'terminal' : remaining[0] || '') : previous[0],
      previous[1] === id ? remaining[0] || '' : previous[1],
    ]);
  }
  function closeCurrent() {
    if (settings) setSettings(false);
    else if (current) {
      const id = selected[activePane];
      if ((id === 'terminal' && terminalOpen) || files.includes(id)) closeTab(id);
      else closeWorkspace();
    }
  }
  async function openFile(entry: Entry) {
    if (!documents[entry.path]) throw uiMessage('demo:noDemoContentForThisFile');
    setFiles((previous) => (previous.includes(entry.path) ? previous : [...previous, entry.path]));
    activate(entry.path);
  }
  function toggleFiles() {
    setSidebar(false);
    setFocus(false);
    setFilesOpen(true);
    if (narrow) setNarrowPanel((previous) => (previous === 'files' ? null : 'files'));
    else setFilesOpen(!filesShown);
  }
  function toggleMonitor() {
    setFocus(false);
    setMonitorOpen(true);
    if (narrow) setNarrowPanel((previous) => (previous === 'monitor' ? null : 'monitor'));
    else setMonitorOpen(!monitorShown);
  }
  function moveWorkspace(id: string, target: string) {
    setItems((previous) => {
      const next = [...previous];
      const source = next.findIndex((item) => item.id === id);
      const destination = next.findIndex((item) => item.id === target);
      next.splice(destination, 0, ...next.splice(source, 1));
      return next;
    });
  }
  const commands: WorkbenchCommand[] = [
    ...demoScenes.map((item) => ({
      id: `demo-${item.id}`,
      label: item.label,
      search: translate('demo:demoMode'),
      kind: 'command' as const,
      run: () => onScene(item.id),
    })),
    { id: 'exit-demo', label: translate('demo:exitDemoMode'), kind: 'command', run: onExit },
    {
      id: 'palette',
      label: translate('demo:commandSearch'),
      kind: 'command',
      shortcut: shortcutLabel(shortcuts.palette),
      run: () => setPalette(true),
    },
    {
      id: 'connections',
      label: translate('demo:openConnectionCenter'),
      kind: 'command',
      run: () => selectWorkspace(''),
    },
    {
      id: 'settings',
      label: translate('demo:openSettings'),
      kind: 'command',
      shortcut: shortcutLabel(shortcuts.settings),
      run: () => setSettings(true),
    },
    ...(current
      ? [
          {
            id: 'files',
            label: translate('demo:showRemoteFiles'),
            kind: 'command' as const,
            run: toggleFiles,
          },
          {
            id: 'monitor',
            label: translate('demo:toggleMonitoringPanel'),
            kind: 'command' as const,
            run: toggleMonitor,
          },
          {
            id: 'focus',
            label: translate('demo:toggleFocusMode'),
            kind: 'command' as const,
            run: () => setFocus((value) => !value),
          },
          {
            id: 'closeTab',
            label: translate('demo:closeCurrentTab'),
            kind: 'command' as const,
            shortcut: shortcutLabel(shortcuts.closeTab),
            run: closeCurrent,
          },
          {
            id: 'closeWorkspace',
            label: translate('demo:closeWorkspace'),
            kind: 'command' as const,
            shortcut: shortcutLabel(shortcuts.closeWorkspace),
            run: () => closeWorkspace(),
          },
        ]
      : []),
    ...items.map((item) => ({
      id: `workspace-${item.id}`,
      label: item.name,
      detail: `SSH · ${item.username}@${item.host}:${item.port}`,
      kind: 'workspace' as const,
      run: () => selectWorkspace(item.id),
    })),
    ...(['nextWorkspace', 'previousWorkspace'] as const).map((id) => ({
      id,
      label:
        id === 'nextWorkspace'
          ? translate('demo:nextWorkspace')
          : translate('demo:previousWorkspace'),
      kind: 'command' as const,
      run: () => {
        const ids = ['', ...items.map((item) => item.id)];
        selectWorkspace(
          ids[(ids.indexOf(active) + (id === 'nextWorkspace' ? 1 : -1) + ids.length) % ids.length],
        );
      },
    })),
    ...(['uiZoomIn', 'uiZoomOut', 'uiZoomReset'] as const)
      .filter((id) =>
        id === 'uiZoomIn'
          ? appearance.uiZoom < 2
          : id === 'uiZoomOut'
            ? appearance.uiZoom > 1
            : appearance.uiZoom !== 1,
      )
      .map((id) => ({
        id,
        label:
          id === 'uiZoomIn'
            ? translate('demo:zoomInInterface')
            : id === 'uiZoomOut'
              ? translate('demo:zoomOutInterface')
              : translate('demo:actualInterfaceSize'),
        kind: 'command' as const,
        run: () =>
          update({
            ...appearance,
            uiZoom:
              id === 'uiZoomReset'
                ? 1
                : uiZoomLevels[
                    uiZoomLevels.indexOf(appearance.uiZoom) + (id === 'uiZoomIn' ? 1 : -1)
                  ],
          }),
      })),
  ];
  const dispatch = useRef<(id: string) => boolean>(() => false);
  dispatch.current = (id) => {
    if (root.current?.querySelector('[role=dialog]')) return false;
    const command = commands.find((command) => command.id === id);
    if (!command) return false;
    command.run();
    return true;
  };
  useEffect(
    () => Events.On('app:menu-command', (event) => dispatch.current(event.data as string)),
    [],
  );
  const menuState = JSON.stringify(
    palette
      ? {}
      : Object.fromEntries(
          commands.map((command) => [
            command.id,
            command.shortcut === translate('demo:unassigned') ? '' : command.shortcut || '',
          ]),
        ),
  );
  useEffect(() => {
    if (System.IsMac())
      void Events.Emit('app:menu-state', JSON.parse(menuState) as Record<string, string>).catch(
        (error) => setError(error),
      );
  }, [menuState, setError]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        event.isComposing ||
        event.repeat ||
        event
          .composedPath()
          .some((target) => target instanceof HTMLElement && target.matches('[role=dialog]'))
      )
        return;
      const key = eventShortcut(event);
      if (!key) return;
      const definition = shortcutDefinitions.find((item) => shortcuts[item.id] === key);
      if (!definition) return;
      const inTerminal = (event.target as HTMLElement).closest('.xterm');
      if (definition.scope === 'terminal' && inTerminal) {
        event.preventDefault();
        event.stopImmediatePropagation();
        terminal.current?.action(definition.id);
      } else if (dispatch.current(definition.id)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [shortcuts]);
  const tabs = [
    ...(terminalOpen
      ? [{ id: 'terminal', label: translate('demo:terminal1'), terminal: true }]
      : []),
    ...files.map((path) => ({
      id: path,
      label: path.slice(path.lastIndexOf('/') + 1),
      terminal: false,
      dirty: dirty(path),
    })),
  ];
  function pairFileAndTerminal() {
    const file = files.includes(selected[activePane])
      ? selected[activePane]
      : (files[0] ?? initialFiles[0]);
    setTerminalOpen(true);
    setFiles((previous) => (previous.includes(file) ? previous : [...previous, file]));
    setSplit(true);
    setSelected([file, 'terminal']);
    setActivePane(selected[activePane] === file ? 0 : 1);
  }
  function paneTabs(pane: number) {
    return (
      <PaneTabs
        key={pane}
        pane={pane}
        items={tabs.filter((tab) => paneFor(tab.id) === pane)}
        selected={selected[pane]}
        focused={activePane === pane}
        hidden={false}
        column={pane === 0 ? 1 : 3}
        creating
        newShortcut={shortcutLabel(shortcuts.newTerminal)}
        closeShortcut={shortcutLabel(shortcuts.closeTab)}
        onSelect={activate}
        onClose={closeTab}
        onNew={() => {}}
      />
    );
  }
  return {
    scene,
    onScene,
    onExit,
    items,
    setItems,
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
    settings,
    setSettings,
    sidebar,
    setSidebar,
    sidebarWidth,
    setSidebarWidth,
    settingsSection,
    setSettingsSection,
    fontSize,
    setFontSize,
    palette,
    setPalette,
    error,
    narrow,
    narrowPanel,
    setNarrowPanel,
    root,
    terminal,
    current,
    visible,
    filesShown,
    monitorShown,
    paneFor,
    shown,
    dirty,
    selectWorkspace,
    open,
    closeWorkspace,
    openFile,
    toggleFiles,
    toggleMonitor,
    moveWorkspace,
    commands,
    tabs,
    pairFileAndTerminal,
    paneTabs,
  };
}
