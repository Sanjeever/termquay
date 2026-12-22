import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index';
import { CaptureAIReference } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import type { Draft } from '../files/fileDrafts';
import SelectControl from '../../components/SelectControl';
import { Button } from '../../components/ui';

export type EditProposal = {
  /** Canonical file selected during the tool call. */
  path: string;
  /** Content revision verified by the backend. */
  revision: string;
  /** Original file decoding. */
  encoding: string;
  /** Unique text to replace. */
  before: string;
  /** Proposed literal text. */
  after: string;
};

export function contextSources(): Record<string, [string, string?]> {
  return {
    resource_snapshot: [t('ai:metrics')],
    process_list: [t('ai:processes')],
    port_list: [t('ai:ports')],
    service_list: [t('ai:services')],
    service_logs: [t('ai:serviceLog'), 'unit'],
    container_list: [t('ai:containers')],
    container_stats: [t('ai:stats'), 'id'],
    container_logs: [t('ai:containerLog'), 'id'],
    file_read: [t('ai:file'), 'path'],
    file_list: [t('ai:directory'), 'path'],
    log_search: [t('ai:logTail'), 'path'],
  };
}

export function AIContext({
  initialSource,
  workspace,
  drafts,
  onAttach,
  onError,
  onClose,
}: {
  initialSource: string;
  workspace: string;
  drafts: Draft[];
  onAttach: (ref: Reference) => void;
  onError: (e: unknown) => void;
  onClose: () => void;
}) {
  useTranslation();
  const [source, setSource] = useState(initialSource);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const sources = contextSources();
  const field = sources[source]?.[1];
  async function attach() {
    setBusy(true);
    try {
      const draft = drafts.find((d) => !d.sudo && 'draft:' + d.path === source);
      const ref = draft
        ? {
            workspace,
            kind: 'draft',
            terminal: '',
            label: draft.path,
            text: JSON.stringify({
              path: draft.path,
              revision: draft.revision,
              encoding: draft.encoding,
              content: draft.content,
              captured_at: new Date().toISOString(),
            }),
          }
        : await CaptureAIReference(
            workspace,
            source,
            JSON.stringify(
              field ? { [field]: value } : source === 'process_list' ? { order: 'cpu' } : {},
            ),
          );
      if (!alive.current) return;
      onAttach({ ...ref, label: draft?.path ?? sources[source][0] });
      onClose();
    } catch (e) {
      if (alive.current) onError(e);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <div
      className="ai-context-controls"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing && !busy) onClose();
      }}
    >
      <SelectControl
        aria-label={t('ai:source')}
        value={source}
        disabled={busy}
        onChange={(e) => {
          setSource(e.target.value);
          setValue('');
        }}
      >
        {Object.entries(sources).map(([name, [label]]) => (
          <option key={name} value={name}>
            {label}
          </option>
        ))}
        {drafts
          .filter((d) => !d.sudo)
          .map((d) => (
            <option key={d.path} value={'draft:' + d.path}>
              {t('ai:draft')} · {d.path}
            </option>
          ))}
      </SelectControl>
      {field && (
        <input
          placeholder={field}
          aria-label={field}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (value && !busy) void attach();
            }
          }}
        />
      )}
      <Button
        size="sm"
        type="button"
        isLoading={busy}
        isDisabled={
          (!!field && !value) ||
          (!sources[source] && !drafts.some((d) => !d.sudo && 'draft:' + d.path === source))
        }
        onPress={() => void attach()}
      >
        {t('ai:attach')}
      </Button>
      <button
        type="button"
        className="icon-button"
        disabled={busy}
        aria-label={t('ai:cancel')}
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}
