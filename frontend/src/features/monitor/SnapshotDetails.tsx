import type useDiagnosticSnapshots from './useDiagnosticSnapshots';

import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { Button } from '../../components/ui';
import {
  SaveDiagnosticSnapshot,
  ExportDiagnosticSnapshot,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import SelectControl from '../../components/SelectControl';
import ReadonlyDiffView from '../files/ReadonlyDiffView';

export default function SnapshotDetails({
  model,
}: {
  model: ReturnType<typeof useDiagnosticSnapshots>;
}) {
  const {
    items,
    snapshot,
    setSnapshot,
    baseline,
    setBaseline,
    baselineID,
    setBaselineID,
    section,
    setSection,
    expanded,
    setExpanded,
    selected,
    setSelected,
    busy,
    setError,
    saved,
    setSaved,
    setDeleting,
    refresh,
    operation,
    sectionName,
    key,
    before,
    after,
    keys,
    oldSection,
    newSection,
    snapshotSignature,
    same,
  } = model;

  return (
    <>
      {snapshot && (
        <>
          <label className="form-field">
            {translate('monitor:snapshotName')}
            <input
              value={snapshot.info.name}
              maxLength={128}
              disabled={busy}
              onChange={(event) =>
                setSnapshot({
                  ...snapshot,
                  info: { ...snapshot.info, name: event.target.value },
                })
              }
            />
          </label>
          <p className="file-path">
            {snapshot.info.target} · {new Date(snapshot.info.time).toLocaleString(currentLocale())}
          </p>
          <p className="muted">
            {translate('monitor:reviewEachItemBeforeSelectingExportContentsLogs')}
          </p>
          {snapshot.sections.map((item, index) => (
            <section className="inspection-detail" key={`${key(item)}:${index}`}>
              <div className="button-row">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={selected.has(index)}
                    disabled={busy}
                    onChange={(event) =>
                      setSelected((previous) => {
                        const next = new Set(previous);
                        if (event.target.checked) next.add(index);
                        else next.delete(index);
                        return next;
                      })
                    }
                  />
                  {sectionName(item)}
                </label>
                <span
                  className={errorMessage(eventError(item)) || item.truncated ? 'error' : 'muted'}
                >
                  {errorMessage(eventError(item))
                    ? translate('monitor:collectionFailedOrIncomplete')
                    : item.truncated
                      ? translate('monitor:partialTruncated')
                      : translate('monitor:collected')}{' '}
                  · {new Date(item.time).toLocaleTimeString(currentLocale())}
                </span>
                <button
                  className="session-tool"
                  aria-expanded={expanded === index}
                  onClick={() => setExpanded(expanded === index ? -1 : index)}
                >
                  {translate('monitor:viewContents')}
                </button>
              </div>
              {expanded === index && (
                <>
                  {errorMessage(eventError(item)) && (
                    <p className="error">{errorMessage(eventError(item))}</p>
                  )}
                  <pre className="diagnostic-content">{item.content}</pre>
                </>
              )}
            </section>
          ))}
          <div className="button-row">
            <Button
              size="sm"
              variant="light"
              isDisabled={busy || !snapshot.info.name.trim() || saved === snapshotSignature}
              onPress={() =>
                void operation(SaveDiagnosticSnapshot(snapshot), () => {
                  setSaved(snapshotSignature);
                  void refresh().catch((e) => setError(e));
                })
              }
            >
              {saved === snapshotSignature
                ? translate('monitor:savedEncrypted')
                : translate('monitor:saveEncryptedSnapshot')}
            </Button>
            <Button
              size="sm"
              variant="light"
              isDisabled={busy || !selected.size}
              onPress={() =>
                void operation(ExportDiagnosticSnapshot(snapshot, [...selected]), () => {})
              }
            >
              {translate('monitor:exportSelectedItems')}
            </Button>
            {items.some((item) => item.id === snapshot.info.id) && (
              <Button
                size="sm"
                variant="light"
                color="danger"
                isDisabled={busy}
                onPress={() => setDeleting(true)}
              >
                {translate('monitor:removeSavedSnapshot')}
              </Button>
            )}
          </div>
          <label className="form-field">
            {translate('monitor:compareWithAnotherSnapshot')}
            <SelectControl
              value={baselineID}
              disabled={busy}
              onChange={(event) => {
                setBaselineID(event.target.value);
                if (!event.target.value) setBaseline(undefined);
              }}
            >
              <option value="">{translate('monitor:selectComparisonSnapshot')}</option>
              {baseline && !items.some((item) => item.id === baseline.info.id) && (
                <option value={baseline.info.id}>
                  {baseline.info.name} {translate('monitor:currentRun')}
                </option>
              )}
              {items
                .filter((item) => item.id !== snapshot.info.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.target}
                  </option>
                ))}
            </SelectControl>
          </label>
          {baseline && (
            <>
              <p className="file-path">
                {translate('monitor:previous')}
                {baseline.info.target} ·{' '}
                {new Date(baseline.info.time).toLocaleString(currentLocale())}
              </p>
              {baseline.info.identity !== snapshot.info.identity && (
                <p className="muted">
                  {translate('monitor:theSnapshotsHaveDifferentSourceIdentities')}
                </p>
              )}
              <SelectControl
                aria-label={translate('monitor:selectSnapshotComparisonItem')}
                value={section}
                onChange={(event) => setSection(event.target.value)}
              >
                <option value="">
                  {translate('monitor:selectItem')}
                  {keys.filter((name) => !same(name)).length} {translate('monitor:changes')}
                </option>
                {keys.map((name) => (
                  <option key={name} value={name}>
                    {sectionName((after.get(name) || before.get(name))!)} ·{' '}
                    {same(name)
                      ? translate('monitor:unchanged')
                      : translate('monitor:changedOrMissing')}
                  </option>
                ))}
              </SelectControl>
              {section && (
                <ReadonlyDiffView
                  left={
                    oldSection
                      ? [
                          errorMessage(eventError(oldSection)),
                          oldSection.truncated ? translate('monitor:partialTruncated') : '',
                          oldSection.content,
                        ]
                          .filter(Boolean)
                          .join('\n')
                      : undefined
                  }
                  right={
                    newSection
                      ? [
                          errorMessage(eventError(newSection)),
                          newSection.truncated ? translate('monitor:partialTruncated') : '',
                          newSection.content,
                        ]
                          .filter(Boolean)
                          .join('\n')
                      : undefined
                  }
                  leftLabel={translate('monitor:previousSnapshot')}
                  rightLabel={translate('monitor:currentSnapshot')}
                />
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
