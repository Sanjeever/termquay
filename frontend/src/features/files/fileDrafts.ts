import type { Document } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import { formatKey, type EditorFormat } from './editorFormat.ts';

export type PreviousSave = {
  /** Text replaced by a successful save in the current instance. */
  content: string;
  /** Original encoding and line endings. */
  format: EditorFormat;
  /** Local save order for eviction within this workspace. */
  order: number;
  /** SSH instance that supplied this baseline. */
  session: string;
};

export type Draft = Document & {
  previousSave?: PreviousSave;
  saved: string;
  savedFormat?: string;
  reloadEpoch?: number;
  error: unknown;
  errorOperation?: 'save' | 'read';
  saving: boolean;
  needsReview?: boolean;
  recovery?: boolean;
  sudo?: boolean;
};

export function isDirty(draft: Draft) {
  return (
    !!draft.recovery ||
    draft.content !== draft.saved ||
    (!!draft.savedFormat && formatKey(draft) !== draft.savedFormat)
  );
}

export function savedEncoding(draft: Draft) {
  return draft.savedFormat
    ? (JSON.parse(draft.savedFormat).encoding as string)
    : draft.encoding || 'UTF-8';
}

export function withSavedDocument(draft: Draft, document: Document): Draft {
  return {
    ...draft,
    saved: document.content,
    savedFormat: formatKey(document),
    revision: document.revision,
    saving: false,
    error: '',
    errorOperation: undefined,
  };
}

// Budget in UTF-16 code units. Keep at most one baseline per open tab.
export function recordSave(
  drafts: Draft[],
  path: string,
  document: Document,
  session: string,
  limit = 4 * 1024 * 1024,
) {
  const old = drafts.find((item) => item.path === path);
  if (!old) return drafts;
  const next = withSavedDocument(old, document);
  next.previousSave =
    old.savedFormat && old.saved.length <= limit
      ? {
          content: old.saved,
          format: JSON.parse(old.savedFormat) as EditorFormat,
          session,
          order: 1 + drafts.reduce((max, item) => Math.max(max, item.previousSave?.order ?? 0), 0),
        }
      : undefined;
  const updated = drafts.map((item) => (item === old ? next : item));
  const keep = new Set<Draft>();
  for (const item of [...updated].sort(
    (a, b) => (b.previousSave?.order ?? 0) - (a.previousSave?.order ?? 0),
  )) {
    const snapshot = item.previousSave;
    if (!snapshot || snapshot.session !== session || snapshot.content.length > limit) continue;
    keep.add(item);
    limit -= snapshot.content.length;
  }
  return updated.map((item) =>
    item.previousSave && !keep.has(item) ? { ...item, previousSave: undefined } : item,
  );
}

export function fileErrorAction(
  draft: Pick<Draft, 'error' | 'errorOperation' | 'needsReview'>,
  connected: boolean,
): 'reconnect' | 'compare' | 'encoding' | 'reload' | 'save' {
  if (!connected) return 'reconnect';
  const codes = new Set<string>();
  function collect(error: unknown) {
    if (!error || typeof error !== 'object') return;
    if (Array.isArray(error)) {
      error.forEach(collect);
      return;
    }
    const detail = error as { messageCode?: string; cause?: unknown; causes?: unknown[] };
    if (detail.messageCode) codes.add(detail.messageCode);
    collect(detail.cause);
    detail.causes?.forEach(collect);
  }
  collect(draft.error);
  if (
    draft.needsReview ||
    codes.has('backend:remoteFileChangedCompareAndMergeFirst') ||
    codes.has('backend:remoteFileChangedReadItAgainAndCompare')
  )
    return 'compare';
  if (codes.has('backend:cannotRepresentTheCurrentContentUseUTF8')) return 'encoding';
  return draft.errorOperation === 'read' ? 'reload' : 'save';
}
