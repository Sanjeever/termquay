import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import {
  PreviewFolderUpload,
  CancelFileTransferPreview,
  UploadFolderContents,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { FileTransferPreview } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';

const states: Record<string, string> = {
  get new() {
    return translate('files:new');
  },
  get update() {
    return translate('files:updated');
  },
  get same() {
    return translate('files:unchanged');
  },
  get conflict() {
    return translate('files:conflictUnsupported');
  },
};
export default function FolderUploadDialog({
  id,
  remote,
  onClose,
}: {
  id: string;
  remote: string;
  onClose(): void;
}) {
  useTranslation();
  const [preview, setPreview] = useState<FileTransferPreview>();
  const [selected, setSelected] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useMessageState('');
  const [page, setPage] = useState(0);
  const [local, setLocal] = useState('');
  const [remotePath, setRemotePath] = useState(remote);
  const [exclude, setExclude] = useState('');
  const exclusions = () =>
    exclude
      .split('\n')
      .map((value) => value.trim())
      .filter(Boolean);
  const pending = useRef<ReturnType<typeof PreviewFolderUpload>>();
  const disposed = useRef(false);
  const latest = useRef(preview);
  latest.current = preview;
  useEffect(
    () => () => {
      disposed.current = true;
      pending.current?.cancel();
      if (latest.current) void CancelFileTransferPreview(latest.current.id);
    },
    [],
  );
  const allowed = useMemo(() => {
    const blocked = new Set<string>();
    const changes = new Set<string>();
    for (const e of preview?.entries || []) {
      const parents = e.path.split('/');
      parents.pop();
      while (parents.length) {
        const parent = parents.join('/');
        if (e.state === 'conflict') blocked.add(parent);
        if (e.state === 'new' || e.state === 'update') changes.add(parent);
        parents.pop();
      }
    }
    return new Set(
      (preview?.entries || [])
        .filter(
          (e) =>
            e.state !== 'conflict' &&
            (!e.directory || !blocked.has(e.path)) &&
            (e.state === 'new' || e.state === 'update' || (e.directory && changes.has(e.path))),
        )
        .map((e) => e.path),
    );
  }, [preview]);
  function invalidate() {
    if (preview) CancelFileTransferPreview(preview.id).catch((e) => setError(e));
    setPreview(undefined);
    setSelected(new Set());
  }
  async function scan() {
    setBusy(true);
    setError('');
    try {
      if (preview) await CancelFileTransferPreview(preview.id);
      setPreview(undefined);
      setSelected(new Set());
      setPage(0);
      const request = PreviewFolderUpload(id, local.trim(), remotePath, exclusions());
      pending.current = request;
      const value = await request;
      if (disposed.current && value.id) {
        await CancelFileTransferPreview(value.id);
      } else if (value.id) {
        setPreview(value);
        setLocal(value.local);
      }
    } catch (e) {
      if (!disposed.current) setError(e);
    } finally {
      pending.current = undefined;
      if (!disposed.current) setBusy(false);
    }
  }
  return (
    <Modal
      isOpen
      onClose={() => {
        pending.current?.cancel();
        onClose();
      }}
      className="app-dialog directory-sync-dialog"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>{translate('files:uploadFolderContents')}</ModalHeader>
        <ModalBody>
          <label className="form-field">
            {translate('files:localDirectory')}
            <input
              aria-label={translate('files:localSyncDirectory')}
              value={local}
              onChange={(e) => {
                setLocal(e.target.value);
                invalidate();
              }}
              disabled={busy}
            />
          </label>
          <label className="form-field">
            {translate('files:remoteDirectory')}
            <input
              aria-label={translate('files:remoteSyncDirectory')}
              value={remotePath}
              onChange={(e) => {
                setRemotePath(e.target.value);
                invalidate();
              }}
              disabled={busy}
            />
          </label>
          <details>
            <summary>{translate('files:exclusionRules')}</summary>
            <div className="connection-options-fields">
              <label className="form-field">
                {translate('files:exclusionRules')}
                <textarea
                  aria-label={translate('files:syncExclusionRulesOnePerLine')}
                  rows={3}
                  placeholder={'.git\nnode_modules\n*.log'}
                  value={exclude}
                  onChange={(e) => {
                    setExclude(e.target.value);
                    invalidate();
                  }}
                  disabled={busy}
                />
              </label>
            </div>
          </details>
          <Button size="sm" variant="bordered" isDisabled={busy} onPress={() => void scan()}>
            {preview
              ? translate('files:previewAgain')
              : local.trim()
                ? translate('files:previewDifferences')
                : translate('files:selectLocalDirectoryAndPreview')}
          </Button>
          {busy && <p role="status">{translate('files:scanning')}</p>}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {preview && (
            <>
              <div className="button-row">
                <Button size="sm" variant="light" onPress={() => setSelected(new Set(allowed))}>
                  {translate('files:selectUploadItems')}
                </Button>
                <Button size="sm" variant="light" onPress={() => setSelected(new Set())}>
                  {translate('files:clearSelection')}
                </Button>
                <span className="muted">
                  {selected.size} / {preview.entries?.length || 0}
                </span>
              </div>
              <table className="sync-preview">
                <thead>
                  <tr>
                    <th>{translate('files:select')}</th>
                    <th>{translate('files:path')}</th>
                    <th>{translate('files:difference')}</th>
                    <th>{translate('files:bytes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(preview.entries || []).slice(page * 100, (page + 1) * 100).map((e) => (
                    <tr key={e.path}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={translate('files:uploadPath', { value1: e.path })}
                          disabled={!allowed.has(e.path)}
                          checked={selected.has(e.path)}
                          onChange={(event) =>
                            setSelected((prev) => {
                              const next = new Set(prev);
                              if (event.target.checked) next.add(e.path);
                              else next.delete(e.path);
                              return next;
                            })
                          }
                        />
                      </td>
                      <td className="file-path">
                        {e.path}
                        {e.directory ? '/' : ''}
                      </td>
                      <td>{states[e.state]}</td>
                      <td>{e.directory ? '' : e.size}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(preview.entries?.length || 0) > 100 && (
                <div className="button-row">
                  <Button size="sm" isDisabled={page === 0} onPress={() => setPage((p) => p - 1)}>
                    {translate('files:previousPage')}
                  </Button>
                  <span>
                    {page + 1} / {Math.ceil((preview.entries?.length || 0) / 100)}
                  </span>
                  <Button
                    size="sm"
                    isDisabled={(page + 1) * 100 >= (preview.entries?.length || 0)}
                    onPress={() => setPage((p) => p + 1)}
                  >
                    {translate('files:nextPage')}
                  </Button>
                </div>
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            variant="light"
            onPress={() => {
              pending.current?.cancel();
              onClose();
            }}
          >
            {translate('files:cancel')}
          </Button>
          <Button
            color="primary"
            isDisabled={!preview || !selected.size || busy}
            onPress={async () => {
              if (!preview) return;
              setBusy(true);
              try {
                await UploadFolderContents(preview.id, [...selected]);
                onClose();
              } catch (e) {
                setError(e);
              } finally {
                if (!disposed.current) setBusy(false);
              }
            }}
          >
            {translate('files:uploadSelected')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
