import Modal from '../../components/Modal';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { ArrowUp, RefreshCw, Server, Monitor } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import {
  BrowseTransferDirectory,
  PreviewTransferCopy,
  ExecuteDirectorySync,
  CancelDirectorySyncPreview,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Transfer,
  TransferDirectory,
  DirectorySyncPreview,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import SelectControl from '../../components/SelectControl';
import FileIcon from './FileIcon';

import { bytes } from './transferFormat';
import '../../styles/file-compare.css';

type Location = { workspace: string; directory: string; selected: string[] };
export type TransferBrowserRequest = Location & { sequence: number };
type Target = { id: string; name: string };
function Pane({
  side,
  targets,
  disabled,
  visible,
  label,
  onChange,
}: {
  side: Location;
  targets: Target[];
  disabled: boolean;
  visible: boolean;
  label: string;
  onChange(value: Location): void;
}) {
  useTranslation();
  const locale = currentLocale();
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }),
    [locale],
  );
  const [list, setList] = useState<TransferDirectory>();
  const [path, setPath] = useState(side.directory);
  const [error, setError] = useMessageState('');
  const [revision, setRevision] = useState(0);
  const { workspace, directory } = side;
  const selectedNames = useMemo(() => new Set(side.selected), [side.selected]);
  const available = !workspace || targets.some((target) => target.id === workspace);
  const changed = useRef(onChange);
  changed.current = onChange;
  useEffect(() => {
    if (!visible || !available) return;
    let ended = false;
    setList(undefined);
    setError('');
    const request = BrowseTransferDirectory(workspace, directory);
    request
      .then((value) => {
        if (!ended) {
          setList(value);
          setPath(value.path);
          if (!directory) changed.current({ workspace, directory: value.path, selected: [] });
        }
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [workspace, directory, revision, visible, available, setError]);
  return (
    <section className="transfer-browser-pane" aria-label={label}>
      <div className="transfer-location">
        {workspace ? <Server size={15} aria-hidden /> : <Monitor size={15} aria-hidden />}
        <SelectControl
          aria-label={translate('files:fileLocation')}
          value={side.workspace}
          disabled={disabled}
          onChange={(event) =>
            onChange({ workspace: event.target.value, directory: '', selected: [] })
          }
        >
          <option value="">{translate('files:local')}</option>
          {!available && (
            <option value={workspace}>{translate('files:disconnectedLocation')}</option>
          )}
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.name}
            </option>
          ))}
        </SelectControl>
      </div>
      <form
        className="transfer-path-bar"
        onSubmit={(event) => {
          event.preventDefault();
          onChange({ ...side, directory: path, selected: [] });
          setRevision((value) => value + 1);
        }}
      >
        <input
          aria-label={translate('files:directoryPath')}
          value={path}
          disabled={disabled || !available}
          onChange={(event) => setPath(event.target.value)}
        />
        <Button size="sm" variant="light" type="submit" isDisabled={disabled || !available}>
          <RefreshCw size={14} aria-hidden />
          {translate('files:openRefresh')}
        </Button>
        <Button
          size="sm"
          variant="light"
          isDisabled={disabled || !available || !list || list.parent === list.path}
          onPress={() => onChange({ ...side, directory: list!.parent, selected: [] })}
        >
          <ArrowUp size={14} aria-hidden />
          {translate('files:parent')}
        </Button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!available && (
        <p className="error" role="alert">
          {translate('files:disconnectedLocation')}
        </p>
      )}
      {available && !list && !error && <p role="status">{translate('files:loading')}</p>}
      {list?.truncated && (
        <p role="status">{translate('files:directoryExceeds512EntriesListTruncatedEnterA')}</p>
      )}
      <div className="transfer-browser-list">
        <table className="inspection-table">
          <thead>
            <tr>
              <th>{translate('files:select')}</th>
              <th>{translate('files:name')}</th>
              <th>{translate('files:size')}</th>
              <th className="transfer-file-detail">{translate('files:modified')}</th>
              <th className="transfer-file-detail">{translate('files:permissions')}</th>
            </tr>
          </thead>
          <tbody>
            {available &&
              list?.entries?.map((entry) => (
                <tr key={entry.path} data-selected={selectedNames.has(entry.name)}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={translate('files:select2', { value1: entry.name })}
                      disabled={
                        disabled ||
                        entry.symlink ||
                        (!entry.directory && !entry.mode.startsWith('-'))
                      }
                      checked={selectedNames.has(entry.name)}
                      onChange={(event) =>
                        onChange({
                          ...side,
                          selected: event.target.checked
                            ? [...side.selected, entry.name]
                            : side.selected.filter((name) => name !== entry.name),
                        })
                      }
                    />
                  </td>
                  <td>
                    {entry.directory && !entry.symlink ? (
                      <button
                        className="session-tool"
                        disabled={disabled}
                        onClick={() => onChange({ ...side, directory: entry.path, selected: [] })}
                      >
                        <FileIcon {...entry} /> {entry.name}/
                      </button>
                    ) : (
                      <span>
                        <FileIcon {...entry} /> {entry.name}
                        {entry.symlink && ' ↗'}
                      </span>
                    )}
                  </td>
                  <td>{entry.directory ? '' : bytes(entry.size)}</td>
                  <td className="transfer-file-detail">{dateFormat.format(entry.modified)}</td>
                  <td className="transfer-file-detail">{entry.mode}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="transfer-pane-summary">
        <span>
          {translate('files:entryCount', { count: available ? list?.entries?.length || 0 : 0 })}
        </span>
        <span data-active={side.selected.length > 0}>
          {translate('files:selectedCount', { count: side.selected.length })}
        </span>
      </div>
    </section>
  );
}

export default function TransferBrowser({
  targets,
  initial,
  request,
  onTransfer,
  onCompare,
  onClose,
  embedded = false,
  visible = true,
}: {
  targets: Target[];
  initial?: string;
  request?: TransferBrowserRequest;
  onTransfer(value: Transfer): void;
  onCompare(): void;
  onClose(): void;
  embedded?: boolean;
  visible?: boolean;
}) {
  useTranslation();
  const [sides, setSides] = useState<[Location, Location]>(() => [
    { workspace: '', directory: '', selected: [] },
    {
      workspace: request?.workspace ?? initial ?? targets[0]?.id ?? '',
      directory: request?.directory || '',
      selected: request?.selected || [],
    },
  ]);
  const [preview, setPreview] = useState<DirectorySyncPreview>();
  const [selected, setSelected] = useState(new Set<string>());
  const [exclude, setExclude] = useState('');
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const pending = useRef<{ cancel(): void }>();
  const latest = useRef(preview);
  latest.current = preview;
  const handledRequest = useRef(request?.sequence || 0);
  useEffect(() => {
    if (!request || !visible || busy || handledRequest.current === request.sequence) return;
    handledRequest.current = request.sequence;
    if (latest.current) CancelDirectorySyncPreview(latest.current.id).catch(setError);
    setPreview(undefined);
    setSelected(new Set());
    setError('');
    setSides((previous) => [
      previous[0],
      {
        workspace: request.workspace,
        directory: request.directory,
        selected: request.selected,
      },
    ]);
  }, [request, visible, busy, setError]);
  const mounted = useRef(true);
  const endpointsAvailable = sides.every(
    (side) => !side.workspace || targets.some((target) => target.id === side.workspace),
  );
  const available = useRef(endpointsAvailable);
  available.current = endpointsAvailable;
  useEffect(() => {
    if (endpointsAvailable) return;
    pending.current?.cancel();
    if (latest.current) CancelDirectorySyncPreview(latest.current.id).catch(setError);
    setPreview(undefined);
    setSelected(new Set());
  }, [endpointsAvailable, setError]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.cancel();
      if (latest.current) void CancelDirectorySyncPreview(latest.current.id);
    };
  }, []);
  function invalidate() {
    if (preview) CancelDirectorySyncPreview(preview.id).catch((e) => setError(e));
    setPreview(undefined);
    setSelected(new Set());
  }
  async function scan(reverse: boolean) {
    setBusy(true);
    setError('');
    invalidate();
    setPage(0);
    const [source, target] = reverse ? [sides[1], sides[0]] : sides;
    const request = PreviewTransferCopy(
      source.workspace,
      source.directory,
      target.workspace,
      target.directory,
      source.selected,
      exclude
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean),
    );
    pending.current = request;
    try {
      const value = await request;
      if (mounted.current && available.current) {
        setPreview(value);
        setSelected(new Set());
      } else {
        await CancelDirectorySyncPreview(value.id);
      }
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const changes =
    preview?.entries?.filter((entry) => ['new', 'update'].includes(entry.state)) || [];
  const Body = embedded ? 'div' : ModalBody;
  const Footer = embedded ? 'div' : ModalFooter;
  const content = (
    <>
      {!embedded && <ModalHeader>{translate('files:fileManagementAndCopy')}</ModalHeader>}
      <Body className={embedded ? 'transfer-browser-body' : undefined}>
        <div className="file-compare-sides">
          {sides.map((side, index) => (
            <Pane
              key={index}
              side={side}
              targets={targets}
              disabled={busy}
              visible={visible}
              label={translate(index === 0 ? 'files:leftLocation' : 'files:rightLocation')}
              onChange={(value) => {
                invalidate();
                setSides(
                  (previous) =>
                    previous.map((item, i) => (i === index ? value : item)) as [Location, Location],
                );
              }}
            />
          ))}
        </div>
        <details>
          <summary>{translate('files:exclusionRules')}</summary>
          <textarea
            aria-label={translate('files:copyExclusionRulesOnePerLine')}
            rows={3}
            value={exclude}
            disabled={busy}
            onChange={(event) => {
              setExclude(event.target.value);
              invalidate();
            }}
          />
        </details>
        <div className="button-row transfer-preview-actions">
          {[false, true].map((reverse) => (
            <Button
              key={String(reverse)}
              size="sm"
              variant="bordered"
              isDisabled={
                busy ||
                !endpointsAvailable ||
                !sides.every((side) => !!side.directory) ||
                !sides.some((side) => !!side.workspace)
              }
              onPress={() => void scan(reverse)}
            >
              {reverse ? translate('files:previewRightLeft') : translate('files:previewLeftRight')}
              {sides[reverse ? 1 : 0].selected.length
                ? translate('files:items2', { value1: sides[reverse ? 1 : 0].selected.length })
                : translate('files:entireDirectory')}
            </Button>
          ))}
          {busy && (
            <Button size="sm" variant="light" onPress={() => pending.current?.cancel()}>
              {translate('files:cancelCurrentOperation')}
            </Button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {preview && (
          <>
            <p className="file-path">
              {preview.direction === 'download'
                ? `${preview.remote} → ${preview.local}`
                : `${preview.local} → ${preview.remote}`}
            </p>
            <div className="button-row">
              <Button
                size="sm"
                variant="light"
                isDisabled={busy}
                onPress={() =>
                  setSelected(
                    new Set(changes.filter((entry) => !entry.directory).map((entry) => entry.path)),
                  )
                }
              >
                {translate('files:selectAllFileDifferences')}
              </Button>
              <Button
                size="sm"
                variant="light"
                isDisabled={busy}
                onPress={() => setSelected(new Set())}
              >
                {translate('files:clearSelection')}
              </Button>
              <span>
                {selected.size} {translate('files:items')}
              </span>
            </div>
            <table className="inspection-table">
              <thead>
                <tr>
                  <th>{translate('files:select')}</th>
                  <th>{translate('files:path')}</th>
                  <th>{translate('files:difference')}</th>
                  <th>{translate('files:size')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.entries?.slice(page * 100, (page + 1) * 100).map((entry) => (
                  <tr key={entry.path}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={translate('files:copy2', { value1: entry.path })}
                        checked={selected.has(entry.path)}
                        disabled={busy || !['new', 'update'].includes(entry.state)}
                        onChange={(event) =>
                          setSelected((previous) => {
                            const next = new Set(previous);
                            if (event.target.checked) next.add(entry.path);
                            else next.delete(entry.path);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td>
                      {entry.path}
                      {entry.directory && '/'}
                    </td>
                    <td>
                      {
                        {
                          new: translate('files:new'),
                          update: translate('files:overwriteUpdates'),
                          same: translate('files:unchanged'),
                          conflict: translate('files:conflictUnsupported'),
                        }[entry.state]
                      }
                    </td>
                    <td>{entry.directory ? '' : bytes(entry.size)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(preview.entries?.length || 0) > 100 && (
              <div className="button-row">
                <Button size="sm" isDisabled={!page} onPress={() => setPage((value) => value - 1)}>
                  {translate('files:previousPage')}
                </Button>
                <span>{page + 1}</span>
                <Button
                  size="sm"
                  isDisabled={(page + 1) * 100 >= (preview.entries?.length || 0)}
                  onPress={() => setPage((value) => value + 1)}
                >
                  {translate('files:nextPage')}
                </Button>
              </div>
            )}
          </>
        )}
      </Body>
      <Footer className={embedded ? 'transfer-browser-actions' : undefined}>
        <Button variant="light" isDisabled={busy} onPress={onCompare}>
          {translate('files:textFileComparison')}
        </Button>
        {!embedded && (
          <Button variant="light" onPress={onClose}>
            {translate('files:close')}
          </Button>
        )}
        <Button
          color="primary"
          isDisabled={busy || !endpointsAvailable || !preview || !selected.size}
          onPress={async () => {
            if (!preview) return;
            setBusy(true);
            const request = ExecuteDirectorySync(preview.id, [...selected]);
            pending.current = request;
            try {
              const value = await request;
              if (mounted.current) {
                onTransfer(value);
                setPreview(undefined);
                setSelected(new Set());
              }
            } catch (e) {
              if (mounted.current) setError(e);
            } finally {
              if (mounted.current) setBusy(false);
            }
          }}
        >
          {translate('files:copySelected')}
        </Button>
      </Footer>
    </>
  );
  if (embedded)
    return (
      <section className="file-transfer-workspace" aria-label={translate('files:fileTransfers')}>
        {content}
      </section>
    );
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      className="app-dialog"
      scrollBehavior="inside"
      isDismissable={!busy}
    >
      <ModalContent>{content}</ModalContent>
    </Modal>
  );
}
