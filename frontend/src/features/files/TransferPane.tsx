import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { ArrowUp, RefreshCw, Server, Monitor } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import { BrowseTransferDirectory } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { TransferDirectory } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import SelectControl from '../../components/SelectControl';
import FileIcon from './FileIcon';
import { bytes } from './transferFormat';

export type Location = { workspace: string; directory: string; selected: string[] };
export type Target = { id: string; name: string };
export default function TransferPane({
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
