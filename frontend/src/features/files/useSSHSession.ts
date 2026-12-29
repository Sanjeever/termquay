import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';

import { message as uiMessage } from '../../i18n/messages.ts';
import { errorCode } from '../../lib/errors.ts';
import { useEffect } from 'react';
import { Stream } from '@wailsio/runtime';
import {
  ReadRemoteFileEncoded,
  CreateTerminal,
  CloseTerminal,
  WorkspaceRecoveryDrafts,
  CloseWorkspace,
  SetWorkspaceDirty,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { formatKey } from './editorFormat';
import { isImagePath } from './fileTypes';
import { isDirty, savedEncoding } from './fileDrafts';

export default function useSSHSession(
  workspace: ReturnType<typeof useSSHWorkspace>,
  files: ReturnType<typeof useSSHFiles>,
  docks: ReturnType<typeof useSSHDocks>,
  panes: ReturnType<typeof useSSHPanes>,
) {
  const {
    id,
    sessionID,
    initialLayout,
    initialIDs,
    setError,
    disposed,
    draftsRef,
    updateDrafts,
    reads,
    setSelection,
    setActivePane,
    setTerminals,
    tmuxRequest,
    setFileOrder,
    setFileViews,
    setRestoring,
    setRestoreReady,
    restoreEpoch,
    setPendingErrors,
    restoreApplied,
    terminalOwners,
    dirtyCallback,
    stateCallback,
  } = workspace;
  const { setConflict } = files;
  const { previousInstance, viewReady, currentDirty } = docks;
  const { dirty, assignToPane, setActive } = panes;
  /* oxlint-disable react/exhaustive-deps -- The SSH instance owns this stream and outstanding reads; draft and selection changes must not reconnect it. */
  useEffect(() => {
    let ended = false;
    const owner = Stream('workspace');
    owner.onopen = () => {
      if (ended) return;
      owner.send(new TextEncoder().encode(sessionID));
      stateCallback.current('connected');
    };
    owner.onclose = () => {
      if (!ended) stateCallback.current('disconnected');
    };
    if (previousInstance.current !== sessionID) {
      previousInstance.current = sessionID;
      terminalOwners.current.set(sessionID, sessionID);
      setTerminals((prev) => [...prev, sessionID].slice(-16));
      setActive(sessionID);
      updateDrafts((prev) =>
        prev.map((d) => ({
          ...d,
          previousSave: undefined,
          needsReview: true,
          error: uiMessage('files:connectionUpdatedCheckingRemoteVersion'),
        })),
      );
      void (async () => {
        for (const draft of draftsRef.current) {
          if (ended) return;
          const request = ReadRemoteFileEncoded(sessionID, draft.path, savedEncoding(draft));
          reads.current.set(draft.path, request);
          try {
            const current = await request;
            if (ended) return;
            updateDrafts((prev) =>
              prev.map((d) =>
                d.path === draft.path
                  ? d.recovery
                    ? {
                        ...d,
                        saved: current.content,
                        savedFormat: formatKey(current),
                        revision: current.revision,
                        needsReview: true,
                        error: uiMessage('files:recoveredDraftCompareAndMergeFirst'),
                      }
                    : current.content === d.saved &&
                        (!d.savedFormat || formatKey(current) === d.savedFormat)
                      ? { ...d, revision: current.revision, needsReview: false, error: '' }
                      : {
                          ...d,
                          needsReview: true,
                          error: uiMessage('files:remoteContentChangedCompareAndMergeOrReload'),
                        }
                  : d,
              ),
            );
          } catch (e) {
            if (!ended)
              updateDrafts((prev) =>
                prev.map((d) =>
                  d.path === draft.path ? { ...d, needsReview: true, error: e } : d,
                ),
              );
          } finally {
            if (reads.current.get(draft.path) === request) reads.current.delete(draft.path);
          }
        }
      })();
    }
    return () => {
      ended = true;
      tmuxRequest.current?.cancel();
      for (const read of reads.current.values()) read.cancel();
      reads.current.clear();
      owner.close();
      CloseWorkspace(sessionID).catch(() => {});
    };
  }, [sessionID]);
  /* oxlint-enable react/exhaustive-deps */
  /* oxlint-disable react/exhaustive-deps -- Restore the initial layout once per SSH instance or explicit retry, without restarting when drafts change. */
  useEffect(() => {
    if (!initialLayout || restoreApplied.current) return;
    restoreApplied.current = true;
    setRestoring(true);
    let stopped = false;
    const bodyRequest = WorkspaceRecoveryDrafts(id);
    void (async () => {
      try {
        const bodies = await bodyRequest;
        if (stopped) return;
        const paths = [
          ...new Set([
            ...(initialLayout.tabs || []).filter((t) => t.kind === 'file').map((t) => t.path),
            ...(bodies || []).map((d) => d.path),
          ]),
        ];
        if (paths.length > 64) throw uiMessage('files:moreThan64RecoveryFilesReviewOrClear');
        setFileOrder(paths);
        updateDrafts((prev) => [
          ...prev,
          ...(bodies || [])
            .filter((d) => !prev.some((old) => old.path === d.path))
            .map((d) => ({
              path: d.path,
              content: d.content,
              encoding: d.encoding,
              line_ending: d.line_ending,
              bom: d.bom,
              revision: '',
              saved: '',
              saving: false,
              error: uiMessage('files:recoveredDraftCompareWithLatestRemoteContentAfter'),
              needsReview: true,
              recovery: true,
            })),
        ]);
        setFileViews((previous) => ({
          ...previous,
          ...Object.fromEntries((bodies || []).map((body) => [body.path, 'text' as const])),
        }));
        setRestoreReady(true);
        const planned = (initialLayout.tabs || [])
          .map((tab, index) => ({ tab, key: initialIDs[index] }))
          .filter((t) => t.tab.kind === 'terminal');
        if (!planned.length) await CloseTerminal(sessionID);
        if (planned[0]?.tab.tmux_session) await CloseTerminal(sessionID);
        for (let index = 1; index < planned.length; index++) {
          if (planned[index].tab.tmux_session) {
            setTerminals((previous) => [...previous, planned[index].key]);
            continue;
          }
          try {
            const result = await CreateTerminal(sessionID);
            if (stopped) {
              CloseTerminal(result.id);
              return;
            }
            terminalOwners.current.set(result.id, sessionID);
            setTerminals((prev) => [...prev, result.id]);
            const old = planned[index].key;
            assignToPane(result.id, planned[index].tab.pane);
            setSelection((prev) => prev.map((id) => (id === old ? result.id : id)));
          } catch (e) {
            if (!stopped)
              setError(uiMessage('files:someTerminalsCouldNotBeRestored', { value1: e }));
            break;
          }
        }
        for (const path of paths) {
          if (stopped) return;
          if (isImagePath(path) && !bodies?.some((body) => body.path === path)) continue;
          const encoding = draftsRef.current.find((d) => d.path === path)?.encoding || 'UTF-8';
          const request = ReadRemoteFileEncoded(sessionID, path, encoding);
          reads.current.set(path, request);
          try {
            const doc = await request;
            if (stopped || reads.current.get(path) !== request) return;
            updateDrafts((prev) => {
              const old = prev.find((d) => d.path === path);
              return old
                ? prev.map((d) =>
                    d.path === path
                      ? {
                          ...d,
                          revision: doc.revision,
                          saved: doc.content,
                          savedFormat: formatKey(doc),
                          needsReview: !!d.recovery,
                          error: d.recovery
                            ? uiMessage('files:recoveredDraftCompareAndMergeFirst')
                            : '',
                          saving: false,
                        }
                      : d,
                  )
                : [
                    ...prev,
                    {
                      ...doc,
                      saved: doc.content,
                      savedFormat: formatKey(doc),
                      error: '',
                      saving: false,
                    },
                  ];
            });
          } catch (e) {
            if (stopped || reads.current.get(path) !== request) return;
            setPendingErrors((prev) => ({
              ...prev,
              [path]: { message: e, code: errorCode(e), encoding },
            }));
            updateDrafts((prev) =>
              prev.map((d) => (d.path === path ? { ...d, error: e, needsReview: true } : d)),
            );
          } finally {
            if (reads.current.get(path) === request) reads.current.delete(path);
          }
        }
        if (!stopped) {
          setActivePane(initialLayout.active_pane);
          const first = (bodies || [])[0];
          if (first) {
            setActive(first.path);
            setConflict(first.path);
          }
        }
      } catch (e) {
        if (!stopped) setError(e);
      } finally {
        if (!stopped) setRestoring(false);
      }
    })();
    return () => {
      stopped = true;
      bodyRequest.cancel();
    };
  }, [sessionID, restoreEpoch, setError]);
  /* oxlint-enable react/exhaustive-deps */
  useEffect(() => {
    dirtyCallback.current(dirty);
    viewReady.current
      ?.then(() => {
        if (!disposed.current) return SetWorkspaceDirty(id, currentDirty.current);
      })
      .catch((e) => {
        if (!disposed.current) setError(e);
      });
  }, [dirty, id, setError, viewReady, dirtyCallback, currentDirty, disposed]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (draftsRef.current.some((d) => isDirty(d))) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [draftsRef]);
}
