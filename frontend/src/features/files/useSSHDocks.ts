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

export default function useSSHDocks(
  workspace: ReturnType<typeof useSSHWorkspace>,
  sidebarVisible = false,
  onShowFiles?: () => void,
) {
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
  const rightDock = aiOpen && aiEnabled ? 'ai' : monitorOpen ? 'monitor' : null;
  const filesActive = filesOpen && !sidebarVisible;
  const bothFit = !rightDock || filesWidth + rightDockMinimum[rightDock] <= dockSpace;
  const dockedFiles = filesActive && (bothFit || preferredDock === 'files');
  const dockedRight = !filesActive || bothFit || preferredDock !== 'files' ? rightDock : null;
  const toolView =
    narrow &&
    !focus &&
    !(sidebarVisible && narrowPanel === 'files') &&
    (narrowPanel !== 'ai' || aiEnabled)
      ? narrowPanel
      : null;
  const filesShown = !focus && (narrow ? toolView === 'files' : dockedFiles);
  const rightShown = focus ? null : narrow ? toolView : dockedRight;
  const aiShown = rightShown === 'ai';
  const monitorShown = rightShown === 'monitor';
  function showNarrowPanel(panel: WorkspacePanel, toggle = false) {
    if (!narrowPanel) panelReturnFocus.current = lastContentFocus.current;
    setNarrowPanel(toggle && narrowPanel === panel ? null : panel);
  }
  function showFiles(focusPath = false) {
    onShowFiles?.();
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
    onShowFiles?.();
    setFocus(false);
    if (!filesShown) {
      setPreferredDock('files');
      focusFilePathOnOpen.current = true;
    }
    if (narrow) showNarrowPanel('files', !sidebarVisible);
    else setFilesOpen(!filesShown);
  }
  function toggleMonitor() {
    setFocus(false);
    if (!monitorShown) setPreferredDock('monitor');
    if (aiShown) {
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
    setTunnelsOpen(true);
  }
  function closeTunnels() {
    setTunnelsOpen(false);
    restoreToolFocus(tunnelsToggle);
  }
  function restoreToolFocus(button: React.RefObject<HTMLButtonElement>) {
    requestAnimationFrame(() => {
      if (!panels.current?.getClientRects().length) return;
      button.current?.focus({ preventScroll: true });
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
      setAIOpen(true);
      if (narrow) showNarrowPanel('ai');
    } catch (e) {
      setError(e);
    }
  }
  // Persist only widths changed in this workspace, after a drag settles.
  const savedWidths = useRef({ ai: aiWidth, files: filesWidth });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const widths = { ai: aiWidth, files: filesWidth };
      try {
        for (const key of ['ai', 'files'] as const) {
          if (savedWidths.current[key] === widths[key]) continue;
          localStorage.setItem(`termquay.layout.${key}-width`, String(widths[key]));
          savedWidths.current[key] = widths[key];
        }
      } catch (error) {
        setError(error);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [aiWidth, filesWidth, setError]);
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
    tunnelCount,
    setTunnelCount,
    showFiles,
    filesOpen,
    filesWidth,
    setFilesWidth,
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
    tunnelsShown: tunnelsOpen,
    aiShown,
    monitorShown,
    toggleFiles,
    toggleMonitor,
    toggleAI,
    closeAI,
    toggleTunnels,
    closeTunnels,
    queueAIReference,
  };
}
