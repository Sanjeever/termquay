import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';

import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { errorCode } from '../../lib/errors.ts';
import {
  ReadRemoteFileEncoded,
  DownloadFileDraft,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { documentFormat, formatKey } from './editorFormat';
import type { Entry } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import { shellQuote } from '../terminal/shellIntegration';
import { ReadSudoFile } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { isDirty, savedEncoding } from './fileDrafts';
import { SetWorkspaceBrowseOnly } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { EditProposal } from '../ai/AIContext';

export default function useSSHFiles(
  workspace: ReturnType<typeof useSSHWorkspace>,
  docks: ReturnType<typeof useSSHDocks>,
  panes: ReturnType<typeof useSSHPanes>,
  tabActions: ReturnType<typeof useSSHTabs>,
) {
  const {
    sessionID,
    target,
    state,
    setError,
    disposed,
    instance,
    browseOnly,
    setBrowseOnly,
    setChangingMode,
    draftsRef,
    updateDrafts,
    reads,
    saves,
    saveFile,
    setDownloadErrors,
    clearDownloadError,
    terminals,
    fileOrder,
    previewPath,
    setPreviewPath,
    setFileViews,
    restoring,
    restoreReady,
    setPendingErrors,
    terminalOwners,
    directory,
    followDirectory,
    setDirectoryRequest,
    setFileJump,
    terminalDirectories,
    setDirectorySetups,
    applyConflict,
    setReview,
    setSudoConflict,
    setResourceLog,
    setResourceService,
    authorizeSudo,
    terminalHandles,
  } = workspace;
  const { narrow, setNarrowPanel, showFiles } = docks;
  const { active, focusTab, setActive, revealFile, imageFile } = panes;
  const { close, activate } = tabActions;
  async function save(path: string, direct = false) {
    if (browseOnly) {
      setError(uiMessage('files:theWorkspaceIsInFileBrowsingModeAllow'));
      return false;
    }
    return saveFile(path, direct);
  }
  async function downloadDraft(path: string) {
    const draft = draftsRef.current.find((item) => item.path === path);
    if (!draft) return;
    try {
      await DownloadFileDraft({ ...draft, ...documentFormat(draft) });
      if (!disposed.current && instance.current === sessionID) clearDownloadError(path);
    } catch (error) {
      if (!disposed.current && instance.current === sessionID)
        setDownloadErrors((previous) => ({ ...previous, [path]: error }));
    }
  }
  async function toggleBrowseOnly() {
    setChangingMode(true);
    setError('');
    try {
      await SetWorkspaceBrowseOnly(sessionID, !browseOnly);
      setBrowseOnly(!browseOnly);
    } catch (e) {
      setError(e);
    } finally {
      setChangingMode(false);
    }
  }
  async function reviewAgentEdit(proposal: EditProposal) {
    const { path, before, after, encoding, revision } = proposal;
    if (!(await openPath(path, encoding, 'text'))) throw uiMessage('ai:staleEdit');
    const draft = draftsRef.current.find((d) => d.path === path);
    if (
      !draft ||
      draft.sudo ||
      draft.saving ||
      isDirty(draft) ||
      draft.needsReview ||
      draft.revision !== revision ||
      !before ||
      draft.content.split(before).length !== 2
    )
      throw uiMessage('ai:staleEdit');
    setReview({ draft, content: draft.content.replace(before, () => after), owner: sessionID });
  }
  async function openResource(kind: string, path: string) {
    if (state !== 'connected') throw uiMessage('files:sSHWorkspaceIsNotConnectedYet');
    if (kind === 'file') await openPath(path);
    else if (kind === 'directory') {
      showFiles();
      setDirectoryRequest((previous) => ({
        path,
        sequence: (previous?.sequence || 0) + 1,
        locate: true,
      }));
    } else if (kind === 'log') setResourceLog(path);
    else if (kind === 'service') setResourceService(path);
  }
  async function setConflict(path: string) {
    if (!path) {
      applyConflict('');
      setSudoConflict(undefined);
      return;
    }
    const draft = draftsRef.current.find((d) => d.path === path);
    if (draft?.sudo) {
      const authorization = await authorizeSudo(path, savedEncoding(draft), 'read');
      if (!authorization || disposed.current || instance.current !== sessionID) return;
      const request = ReadSudoFile(sessionID, path, authorization.encoding, authorization.password);
      reads.current.set(path, request);
      try {
        const doc = await request;
        if (
          !disposed.current &&
          instance.current === sessionID &&
          reads.current.get(path) === request
        ) {
          setSudoConflict(doc);
          applyConflict(path);
        }
      } catch (e) {
        if (!disposed.current) setError(e);
      } finally {
        if (reads.current.get(path) === request) reads.current.delete(path);
      }
    } else {
      setSudoConflict(undefined);
      applyConflict(path);
    }
  }
  async function openSudo(path = active && !terminals.includes(active) ? active : directory + '/') {
    if (restoring || !restoreReady || state !== 'connected') return;
    const authorization = await authorizeSudo(path, 'UTF-8', 'open');
    if (!authorization || disposed.current || instance.current !== sessionID) return;
    path = authorization.path;
    if (reads.current.has(path) || saves.current.has(path)) return;
    if (!fileOrder.includes(path) && new Set([...fileOrder, ...reads.current.keys()]).size >= 64) {
      setError(uiMessage('files:openFileLimitReached64'));
      return;
    }
    const request = ReadSudoFile(sessionID, path, authorization.encoding, authorization.password);
    reads.current.set(path, request);
    try {
      const doc = await request;
      if (disposed.current || instance.current !== sessionID || reads.current.get(path) !== request)
        return;
      const existing = draftsRef.current.find((d) => d.path === path);
      const needsReview = !!existing && isDirty(existing);
      updateDrafts((previous) => [
        ...previous.filter((d) => d.path !== path),
        {
          ...doc,
          ...(needsReview ? { content: existing!.content, ...documentFormat(existing!) } : {}),
          sudo: true,
          saved: doc.content,
          savedFormat: formatKey(doc),
          needsReview,
          saving: false,
          error: needsReview ? translate('files:compareAndMergeFirst') : '',
        },
      ]);
      setFileViews((previous) => ({ ...previous, [path]: 'text' }));
      setPendingErrors((previous) => {
        const next = { ...previous };
        delete next[path];
        return next;
      });
      revealFile(path);
      if (needsReview) {
        setSudoConflict(doc);
        applyConflict(path);
      }
    } catch (e) {
      if (!disposed.current) setError(e);
    } finally {
      if (reads.current.get(path) === request) reads.current.delete(path);
    }
  }
  function terminalDirectoryStatus(terminal: string, status: 'waiting' | 'inserted') {
    terminalDirectories.current.delete(terminal);
    setDirectorySetups((previous) =>
      previous[terminal] === status ? previous : { ...previous, [terminal]: status },
    );
  }
  function terminalDirectory(terminal: string, path: string, host: string) {
    const targetHost = target
      .slice(target.lastIndexOf('@') + 1, target.lastIndexOf(':'))
      .replace(/^\[|\]$/g, '')
      .toLowerCase();
    if (host && host.replace(/^\[|\]$/g, '').toLowerCase() !== targetHost) {
      terminalDirectoryStatus(terminal, 'waiting');
      return;
    }
    if (state !== 'connected' || terminalOwners.current.get(terminal) !== sessionID) return;
    terminalDirectories.current.set(terminal, path);
    setDirectorySetups((previous) =>
      previous[terminal] === 'ready' ? previous : { ...previous, [terminal]: 'ready' },
    );
    if (followDirectory && terminal === active && directory !== path)
      setDirectoryRequest((previous) => ({ path, sequence: (previous?.sequence || 0) + 1 }));
  }
  function locateInTerminal(path: string) {
    const terminal = terminals.includes(active)
      ? active
      : terminals.find(
          (value) =>
            terminalOwners.current.get(value) === sessionID &&
            !terminalHandles.current.get(value)?.ended(),
        );
    if (!terminal) {
      setError(uiMessage('files:openAnInteractiveTerminalFirst'));
      return;
    }
    setActive(terminal);
    terminalHandles.current.get(terminal)?.insert(`cd -- ${shellQuote(path)}`);
    requestAnimationFrame(() => focusTab(terminal));
  }
  async function openTerminalFile(path: string, line: number) {
    try {
      setFileJump({ path, line, sequence: Date.now() });
      await openPath(path);
    } catch (e) {
      setError(e);
    }
  }
  async function open(entry: Entry, view?: 'text' | 'image') {
    await openPath(entry.path, 'UTF-8', view);
  }
  async function preview(entry: Entry) {
    if (fileOrder.includes(entry.path)) {
      if (narrow) setNarrowPanel(null);
      activate(entry.path);
      return;
    }
    await openPath(entry.path, 'UTF-8', undefined, true);
  }
  async function openPath(
    path: string,
    encoding = 'UTF-8',
    view?: 'text' | 'image',
    preview = false,
  ) {
    if (restoring || !restoreReady) throw uiMessage('files:waitForLocalDraftsToLoadOrRetry');
    const previous = previewPath && draftsRef.current.find((draft) => draft.path === previewPath);
    const replace =
      preview &&
      previewPath &&
      (!previous || (!previous.saving && !previous.sudo && !isDirty(previous)));
    if (
      !replace &&
      !fileOrder.includes(path) &&
      new Set([...fileOrder, ...reads.current.keys()]).size >= 64
    )
      throw uiMessage('files:openFileLimitReached64');
    if (replace) close(previewPath, false, true);
    if (preview) setPreviewPath(path);
    else if (path === previewPath) setPreviewPath('');
    if (view) setFileViews((previous) => ({ ...previous, [path]: view }));
    revealFile(path);
    if (view === 'image' || (view !== 'text' && imageFile(path))) {
      const request = reads.current.get(path);
      reads.current.delete(path);
      request?.cancel();
      return true;
    }
    if (draftsRef.current.some((d) => d.path === path)) return true;
    if (reads.current.has(path)) return;
    setPendingErrors((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    const request = ReadRemoteFileEncoded(sessionID, path, encoding);
    reads.current.set(path, request);
    try {
      const doc = await request;
      if (disposed.current || instance.current !== sessionID || reads.current.get(path) !== request)
        return false;
      updateDrafts((prev) => [
        ...prev,
        { ...doc, saved: doc.content, savedFormat: formatKey(doc), error: '', saving: false },
      ]);
      return true;
    } catch (e) {
      if (
        !disposed.current &&
        instance.current === sessionID &&
        reads.current.get(path) === request
      )
        setPendingErrors((prev) => ({
          ...prev,
          [path]: { message: e, code: errorCode(e), encoding },
        }));
      return false;
    } finally {
      if (reads.current.get(path) === request) reads.current.delete(path);
    }
  }
  return {
    save,
    downloadDraft,
    toggleBrowseOnly,
    reviewAgentEdit,
    openPath,
    openResource,
    setConflict,
    openSudo,
    terminalDirectoryStatus,
    terminalDirectory,
    locateInTerminal,
    openTerminalFile,
    open,
    preview,
  };
}
