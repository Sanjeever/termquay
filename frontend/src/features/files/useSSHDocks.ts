import type useSSHWorkspace from './useSSHWorkspace';
import { type WorkspacePanel, minimumDockSpace, rightDockMinimum } from './useSSHWorkspace';

import { t as translate } from '../../i18n/index.ts';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  RegisterWorkspaceView,
  ReleaseWorkspaceView,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import useAISettings from '../ai/useAISettings';
import { addAIReference } from '../ai/references';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import { useAppearance } from '../settings/AppearanceProvider';

export default function useSSHDocks(workspace: ReturnType<typeof useSSHWorkspace>) {
  const {
    id,
    sessionID,
    state,
    initialLayout,
    onAISettings,
    setError,
    disposed,
    terminals,
    aiToggle,
    tunnelsToggle,
  } = workspace;
  const [tunnelsOpen, setTunnelsOpen] = useState(false);
  const [tunnelsWidth, setTunnelsWidth] = useState(() =>
    Math.max(
      280,
      Math.min(520, Number(localStorage.getItem('termquay.layout.tunnels-width')) || 360),
    ),
  );
  const [tunnelCount, setTunnelCount] = useState(0);
  const [filesOpen, setFilesOpen] = useState(initialLayout?.files_open ?? false);
  const [filesWidth, setFilesWidth] = useState(
    () =>
      initialLayout?.files_width ??
      Math.max(
        200,
        Math.min(
          420,
          Number(
            localStorage.getItem('termquay.layout.files-width') ||
              localStorage.getItem('termquay.layout.sidebar-width'),
          ) || 248,
        ),
      ),
  );
  const { appearance } = useAppearance();
  const compact = appearance.compactSSH;
  const [monitorOpen, setMonitorOpen] = useState(initialLayout?.monitor_open ?? false);
  const aiSettings = useAISettings();
  const aiEnabled = !!aiSettings.settings?.enabled && !aiSettings.locked;
  const [aiOpen, setAIOpen] = useState(false);
  const [aiVisited, setAIVisited] = useState(false);
  const [aiReferences, setAIReferences] = useState<Reference[]>([]);
  const aiReferencesRef = useRef(aiReferences);
  aiReferencesRef.current = aiReferences;
  useEffect(() => {
    setAIReferences([]);
    aiReferencesRef.current = [];
  }, [sessionID]);
  const [aiWidth, setAIWidth] = useState(() =>
    Math.max(300, Math.min(600, Number(localStorage.getItem('termquay.layout.ai-width')) || 380)),
  );
  const [focus, setFocus] = useState(initialLayout?.focus || false);
  const [dockSpace, setDockSpace] = useState(0);
  const narrow = dockSpace < minimumDockSpace;
  const [narrowPanel, setNarrowPanel] = useState<WorkspacePanel | null>(null);
  const [preferredDock, setPreferredDock] = useState<WorkspacePanel>('files');
  const previousInstance = useRef(sessionID);
  const viewReady = useRef<Promise<void>>();
  const currentDirty = useRef(false);
  const panels = useRef<HTMLDivElement>(null);
  const terminalWidth = useRef<HTMLDivElement>(null);
  const lastContentFocus = useRef<HTMLElement>();
  const panelReturnFocus = useRef<HTMLElement>();
  const filePathInput = useRef<HTMLInputElement>(null);
  const focusFilePathOnOpen = useRef(false);
  const previousToolView = useRef<WorkspacePanel | null>(null);
  const rightDock = tunnelsOpen
    ? 'tunnels'
    : aiOpen && aiEnabled
      ? 'ai'
      : monitorOpen
        ? 'monitor'
        : null;
  const bothFit = !rightDock || filesWidth + rightDockMinimum[rightDock] <= dockSpace;
  const dockedFiles = filesOpen && (bothFit || preferredDock === 'files');
  const dockedRight = !filesOpen || bothFit || preferredDock !== 'files' ? rightDock : null;
  const toolView = narrow && !focus && (narrowPanel !== 'ai' || aiEnabled) ? narrowPanel : null;
  const filesShown = !focus && (narrow ? toolView === 'files' : dockedFiles);
  const rightShown = focus ? null : narrow ? toolView : dockedRight;
  const tunnelsShown = rightShown === 'tunnels';
  const aiShown = rightShown === 'ai';
  const monitorShown = rightShown === 'monitor';
  function showNarrowPanel(panel: WorkspacePanel, toggle = false) {
    if (!narrowPanel) panelReturnFocus.current = lastContentFocus.current;
    setNarrowPanel(toggle && narrowPanel === panel ? null : panel);
  }
  function applyPanelPreset(preset: 'development' | 'operations' | 'diagnostics') {
    const preferred = preset === 'development' ? 'files' : 'monitor';
    setFocus(false);
    setAIOpen(false);
    setTunnelsOpen(false);
    setPreferredDock(preferred);
    setFilesOpen(preset !== 'operations');
    setMonitorOpen(preset !== 'development');
    if (narrow) showNarrowPanel(preferred);
  }
  function showFiles(focusPath = false) {
    setFocus(false);
    setPreferredDock('files');
    if (focusPath) {
      if (filesShown) filePathInput.current?.focus({ preventScroll: true });
      else focusFilePathOnOpen.current = true;
    }
    if (narrow) showNarrowPanel('files');
    else setFilesOpen(true);
  }
  function toggleFiles() {
    setFocus(false);
    if (!filesShown) {
      setPreferredDock('files');
      focusFilePathOnOpen.current = true;
    }
    if (narrow) showNarrowPanel('files', true);
    else setFilesOpen(!filesShown);
  }
  function toggleMonitor() {
    setFocus(false);
    if (!monitorShown) setPreferredDock('monitor');
    setTunnelsOpen(false);
    if (aiShown || tunnelsShown) {
      setAIOpen(false);
      setMonitorOpen(true);
      if (narrow) showNarrowPanel('monitor');
    } else if (narrow) showNarrowPanel('monitor', true);
    else setMonitorOpen(!monitorShown);
  }
  function toggleAI() {
    if (state !== 'connected' || aiSettings.locked) return;
    if (!aiEnabled) {
      onAISettings();
      return;
    }
    setFocus(false);
    if (!aiShown) setPreferredDock('ai');
    setTunnelsOpen(false);
    setAIVisited(true);
    if (narrow) showNarrowPanel('ai', true);
    else setAIOpen(!aiShown);
  }
  function closeAI() {
    setAIOpen(false);
    if (narrow) setNarrowPanel(null);
    else restoreToolFocus(aiToggle);
  }
  function toggleTunnels() {
    setFocus(false);
    if (!tunnelsShown) setPreferredDock('tunnels');
    setAIOpen(false);
    setMonitorOpen(false);
    if (narrow) showNarrowPanel('tunnels', true);
    else setTunnelsOpen(!tunnelsShown);
  }
  function closeTunnels() {
    setTunnelsOpen(false);
    if (narrow) setNarrowPanel(null);
    else restoreToolFocus(tunnelsToggle);
  }
  function restoreToolFocus(button: React.RefObject<HTMLButtonElement>) {
    // An unpinned tool leaves the toolbar together with its panel.
    requestAnimationFrame(() => {
      if (!panels.current?.getClientRects().length) return;
      const target =
        button.current ??
        panels.current.parentElement?.querySelector<HTMLButtonElement>('[data-tool-picker]');
      target?.focus({ preventScroll: true });
    });
  }
  function queueAIReference(reference: Reference) {
    try {
      const next = addAIReference(
        aiReferencesRef.current,
        {
          ...reference,
          label: reference.kind
            ? reference.label
            : translate('files:terminal', { value1: terminals.indexOf(reference.terminal) + 1 }),
        },
        sessionID,
      );
      aiReferencesRef.current = next;
      setAIReferences(next);
      setFocus(false);
      setPreferredDock('ai');
      setAIVisited(true);
      setTunnelsOpen(false);
      setAIOpen(true);
      if (narrow) showNarrowPanel('ai');
    } catch (e) {
      setError(e);
    }
  }
  // Persist only widths changed in this workspace, after a drag settles.
  const savedWidths = useRef({ ai: aiWidth, files: filesWidth, tunnels: tunnelsWidth });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const widths = { ai: aiWidth, files: filesWidth, tunnels: tunnelsWidth };
      try {
        for (const key of ['ai', 'files', 'tunnels'] as const) {
          if (savedWidths.current[key] === widths[key]) continue;
          localStorage.setItem(`termquay.layout.${key}-width`, String(widths[key]));
          savedWidths.current[key] = widths[key];
        }
      } catch (error) {
        setError(error);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [aiWidth, filesWidth, tunnelsWidth, setError]);
  useLayoutEffect(() => {
    const element = panels.current;
    const reserve = terminalWidth.current;
    if (!element || !reserve) return;
    const observer = new ResizeObserver(() => {
      if (!element.clientWidth) return;
      const available = Math.max(0, element.clientWidth - reserve.clientWidth);
      setDockSpace(available);
      const next = available < minimumDockSpace;
      if (next === narrow) return;
      const active = document.activeElement;
      const expanded = element.querySelector('.monitor-dock-expanded:not([hidden])');
      const activePanel = active?.closest<HTMLElement>(
        '[data-workspace-panel], [data-workspace-tool][aria-pressed=true]',
      );
      const panel = (activePanel?.dataset.workspacePanel ||
        activePanel?.dataset.workspaceTool ||
        (expanded ? 'monitor' : null)) as WorkspacePanel | null;
      if (next) setNarrowPanel(panel);
      else {
        if (narrowPanel) setPreferredDock(narrowPanel);
        if (narrowPanel === 'files') setFilesOpen(true);
        if (narrowPanel === 'monitor') {
          setAIOpen(false);
          setMonitorOpen(true);
        }
        if (narrowPanel === 'ai') setAIOpen(true);
        if (narrowPanel === 'tunnels') setTunnelsOpen(true);
        setNarrowPanel(null);
      }
    });
    observer.observe(element);
    observer.observe(reserve);
    return () => observer.disconnect();
  }, [narrow, narrowPanel]);

  useEffect(() => {
    disposed.current = false;
    viewReady.current = RegisterWorkspaceView(id);
    viewReady.current
      .then(() => {
        if (disposed.current) ReleaseWorkspaceView(id);
      })
      .catch((e) => {
        if (!disposed.current) setError(e);
      });
    return () => {
      disposed.current = true;
      ReleaseWorkspaceView(id).catch(() => {});
    };
  }, [id, setError, disposed]);
  return {
    tunnelsWidth,
    setTunnelsWidth,
    tunnelCount,
    setTunnelCount,
    showFiles,
    filesOpen,
    filesWidth,
    setFilesWidth,
    compact,
    monitorOpen,
    aiSettings,
    aiEnabled,
    aiVisited,
    aiReferences,
    setAIReferences,
    aiWidth,
    setAIWidth,
    focus,
    setFocus,
    dockSpace,
    narrow,
    setNarrowPanel,
    previousInstance,
    viewReady,
    currentDirty,
    panels,
    terminalWidth,
    lastContentFocus,
    panelReturnFocus,
    filePathInput,
    focusFilePathOnOpen,
    previousToolView,
    toolView,
    filesShown,
    tunnelsShown,
    aiShown,
    monitorShown,
    applyPanelPreset,
    toggleFiles,
    toggleMonitor,
    toggleAI,
    closeAI,
    toggleTunnels,
    closeTunnels,
    queueAIReference,
  };
}
