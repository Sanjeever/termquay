import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { useMemo } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';
import SelectControl from '../../components/SelectControl';
import { bytes } from './transferFormat';

import useRemoteLog from './useRemoteLog';
export default function RemoteLogDialog(props: Parameters<typeof useRemoteLog>[0]) {
  const model = useRemoteLog(props);
  const {
    path,
    onClose,
    slice,
    follow,
    setFollow,
    error,
    setError,
    busy,
    options,
    setOptions,
    view,
    filterError,
    filtering,
    autoScroll,
    setAutoScroll,
    unread,
    unreadBytes,
    trimmed,
    presets,
    presetID,
    setPresetID,
    presetName,
    setPresetName,
    presetError,
    setPresetError,
    savingPreset,
    deletingPreset,
    setDeletingPreset,
    content,
    load,
    resumeScroll,
    savePreset,
    deletePreset,
  } = model;

  const rows = useMemo(
    () =>
      view?.rows.map((row, index) => {
        let position = 0;
        const parts = row.highlights.flatMap((highlight, match) => {
          const previous = row.text.slice(position, highlight.start);
          position = highlight.end;
          return [
            previous,
            <mark key={match}>{row.text.slice(highlight.start, highlight.end)}</mark>,
          ];
        });
        return (
          <div key={index}>
            {row.gap && <div className="remote-log-gap">···</div>}
            {parts}
            {row.text.slice(position) || (row.text ? '' : '\n')}
          </div>
        );
      }),
    [view],
  );
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      className="app-dialog remote-log-dialog"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>{path.split('/').pop()}</ModalHeader>
        <ModalBody>
          <div className="button-row">
            <Button
              size="sm"
              variant="light"
              isDisabled={busy || !slice?.start}
              onPress={() => {
                setFollow(false);
                void load('older');
              }}
            >
              {translate('files:earlierContent')}
            </Button>
            <Button
              size="sm"
              variant="light"
              isLoading={busy}
              onPress={() => {
                resumeScroll();
                void load('refresh');
              }}
            >
              {translate('files:readTail')}
            </Button>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={follow}
                onChange={(event) => setFollow(event.target.checked)}
              />
              {translate('files:followAppendedContent')}
            </label>
            <Button
              size="sm"
              variant="light"
              aria-pressed={!autoScroll}
              onPress={() => (autoScroll ? setAutoScroll(false) : resumeScroll())}
            >
              {autoScroll
                ? translate('files:pauseScrolling')
                : unreadBytes
                  ? translate('files:viewNewLines', {
                      value1: unread + (slice?.content.endsWith('\n') ? 0 : 1),
                    })
                  : translate('files:scrollToLatest')}
            </Button>
          </div>
          <div className="remote-log-filters">
            <input
              aria-label={translate('files:filterLogLinesAlreadyRead')}
              placeholder={translate('files:filterReadContent')}
              value={options.filter}
              onChange={(event) =>
                setOptions((previous) => ({ ...previous, filter: event.target.value }))
              }
              maxLength={128}
            />
            <input
              aria-label={translate('files:excludeLogLines')}
              placeholder={translate('files:exclude')}
              value={options.exclude}
              onChange={(event) =>
                setOptions((previous) => ({ ...previous, exclude: event.target.value }))
              }
              maxLength={128}
            />
            <input
              aria-label={translate('files:highlightLogKeywords')}
              placeholder={translate('files:highlight')}
              value={options.highlight}
              onChange={(event) =>
                setOptions((previous) => ({ ...previous, highlight: event.target.value }))
              }
              maxLength={128}
            />
          </div>
          <div className="button-row">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={options.regex}
                onChange={(event) =>
                  setOptions((previous) => ({ ...previous, regex: event.target.checked }))
                }
              />
              {translate('files:regexp')}
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={options.case_sensitive}
                onChange={(event) =>
                  setOptions((previous) => ({ ...previous, case_sensitive: event.target.checked }))
                }
              />
              {translate('files:matchCase')}
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={options.format_json}
                onChange={(event) =>
                  setOptions((previous) => ({ ...previous, format_json: event.target.checked }))
                }
              />
              {translate('files:formatJSON')}
            </label>
            <label className="checkbox-label">
              {translate('files:context')}
              <SelectControl
                aria-label={translate('files:matchingContextLines')}
                value={options.context_lines}
                onChange={(event) =>
                  setOptions((previous) => ({
                    ...previous,
                    context_lines: Number(event.target.value),
                  }))
                }
              >
                {[0, 1, 3, 5, 10].map((value) => (
                  <option key={value} value={value}>
                    {value} {translate('files:lines')}
                  </option>
                ))}
              </SelectControl>
            </label>
          </div>
          <details>
            <summary>{translate('files:saveAndReuseRules')}</summary>
            <div className="button-row">
              <SelectControl
                aria-label={translate('files:savedLogRules')}
                disabled={savingPreset}
                value={presetID}
                onChange={(event) => {
                  const item = presets.find((value) => value.id === event.target.value);
                  setPresetID(item?.id || '');
                  setPresetName(item?.name || '');
                  setDeletingPreset(false);
                  if (item)
                    setOptions({
                      filter: item.filter,
                      exclude: item.exclude,
                      highlight: item.highlight,
                      regex: item.regex,
                      case_sensitive: item.case_sensitive,
                      context_lines: item.context_lines,
                      format_json: item.format_json,
                    });
                }}
              >
                <option value="">{translate('files:newRule')}</option>
                {presets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </SelectControl>
              <input
                aria-label={translate('files:logRuleName')}
                placeholder={translate('files:ruleName')}
                maxLength={128}
                disabled={savingPreset}
                value={presetName}
                onChange={(event) => {
                  setPresetName(event.target.value);
                  setDeletingPreset(false);
                }}
              />
              <Button
                size="sm"
                variant="light"
                isLoading={savingPreset}
                isDisabled={!presetName.trim() || !!filterError || filtering}
                onPress={() => void savePreset()}
              >
                {presetID ? translate('files:updateRule') : translate('files:saveRule')}
              </Button>
              {presetID && (
                <Button
                  size="sm"
                  variant="light"
                  color="danger"
                  isDisabled={savingPreset}
                  onPress={() => void deletePreset()}
                >
                  {deletingPreset
                    ? translate('files:confirmDeletingRule')
                    : translate('files:deleteRule')}
                </Button>
              )}
            </div>
            <ErrorNotice message={presetError} onDismiss={() => setPresetError('')} />
          </details>
          <p className="file-path">{path}</p>
          <ErrorNotice message={error} onDismiss={() => setError('')} />
          <ErrorNotice message={filterError} />
          <div
            className="remote-log-content"
            ref={content}
            role="region"
            aria-label={translate('files:logContentAlreadyRead')}
            aria-busy={filtering}
            tabIndex={0}
            onScroll={(event) => {
              const node = event.currentTarget;
              if (node.scrollHeight - node.scrollTop - node.clientHeight > 12) setAutoScroll(false);
              else if (!filtering) resumeScroll();
            }}
          >
            {rows}
          </div>
          <div className="session-status">
            {translate('files:bytes3')}
            {slice?.start || 0}–{slice?.end || 0} / {slice?.size || 0}
            {filtering
              ? translate('files:filtering')
              : view &&
                translate('files:readLinesMatched', { value1: view.scanned, value2: view.matched })}
            {unreadBytes > 0 && translate('files:unread', { value1: bytes(unreadBytes) })}
            {trimmed && translate('files:earlierContentEvictedFromCache')}
            {view?.truncated && translate('files:displayLimitReached')}
            {view?.highlightLimited && translate('files:highlightLimitReached')}
            {!!view?.unformatted &&
              translate('files:jSONLinesCouldNotBeFormattedAndRetain', {
                value1: view.unformatted,
              })}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {translate('files:close')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
