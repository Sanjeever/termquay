import { t as translate } from '../../i18n/index.ts';

import { lazy, Suspense, useState, type CSSProperties } from 'react';
import Modal from '../../components/Modal';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import { DropdownTrigger, DropdownMenu, DropdownSection, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Tooltip from '../../components/Tooltip';
import { undo, redo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import Icon from '../../components/Icon';
import { editorLanguages, type EditorLanguageID } from './editorLanguage';
import SelectControl from '../../components/SelectControl';
import ErrorNotice from '../../components/ErrorNotice';
import { editorEncodings } from './editorFormat';

import AttachContext from '../ai/AttachContext';
import useCodeEditor from './useCodeEditor';
const ReadonlyDiffView = lazy(() => import('./ReadonlyDiffView'));

export default function CodeEditor(props: Parameters<typeof useCodeEditor>[0]) {
  const model = useCodeEditor(props);
  const [comparing, setComparing] = useState(false);
  const previous = props.previousSave;
  const {
    path,
    format,
    saving,
    dirty,
    onSave,
    onReload,
    onDownload,
    demo,
    host,
    view,
    position,
    historyState,
    fontSize,
    setFontSize,
    wrap,
    setWrap,
    error,
    setError,
    languageOverride,
    setLanguageOverride,
    languageError,
    setLanguageEpoch,
    mode,
    updateFormat,
    preference,
  } = model;

  function action(
    label: string,
    name: Parameters<typeof Icon>[0]['name'],
    run: () => void,
    disabled = false,
  ) {
    return (
      <Tooltip content={label}>
        <button
          type="button"
          className="icon-button"
          aria-label={label}
          disabled={disabled}
          onClick={run}
        >
          <Icon name={name} width="16" />
        </button>
      </Tooltip>
    );
  }
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  return (
    <>
      <div className="editor-toolbar" aria-label={translate('files:fileEditorToolbar')}>
        {action(
          translate('files:undoZ', { value1: mod }),
          'undo',
          () => {
            if (view.current) undo(view.current);
          },
          !historyState.undo,
        )}
        {action(
          translate('files:redoShiftZ', { value1: mod }),
          'redo',
          () => {
            if (view.current) redo(view.current);
          },
          !historyState.redo,
        )}
        <span className="editor-toolbar-divider" />
        <button
          className="editor-save"
          aria-label={translate('files:saveS', { value1: mod })}
          disabled={saving || !dirty}
          onClick={onSave}
        >
          <Icon name="save" width="15" />
          {translate('files:save')}
        </button>
        <span className="editor-save-state" role="status" aria-live="polite">
          {saving ? translate('files:saving') : dirty ? translate('files:unsaved') : null}
        </span>
        {action(translate('files:searchF', { value1: mod }), 'search', () => {
          if (view.current) openSearchPanel(view.current);
        })}
        <AttachContext
          kind="draft"
          label={path}
          disabled={!props.content}
          read={() => {
            const editor = view.current?.state;
            if (!editor || editor.selection.main.empty) return props.content;
            return editor.sliceDoc(editor.selection.main.from, editor.selection.main.to);
          }}
        />
        {previous &&
          action(translate('files:comparePrevious'), 'history', () => setComparing(true), saving)}
        {previous && comparing && props.visible && (
          <Modal
            isOpen
            className="app-dialog file-conflict-dialog"
            onClose={() => setComparing(false)}
          >
            <ModalContent>
              <ModalHeader>
                {translate('files:comparePrevious')} · {path}
              </ModalHeader>
              <ModalBody>
                <div className="conflict-labels">
                  <span>
                    {translate('files:beforeSave')} · {previous.format.encoding} ·{' '}
                    {previous.format.line_ending}
                    {previous.format.bom && ' · BOM'}
                  </span>
                  <span>
                    {translate('files:currentDraft')} · {format.encoding} · {format.line_ending}
                    {format.bom && ' · BOM'}
                  </span>
                </div>
                <Suspense fallback={<p>{translate('files:loadingDiffView')}</p>}>
                  <ReadonlyDiffView
                    left={previous.content}
                    right={props.content}
                    leftLabel={translate('files:beforeSave')}
                    rightLabel={translate('files:currentDraft')}
                  />
                </Suspense>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={() => setComparing(false)}>
                  {translate('files:cancel')}
                </Button>
                <Button
                  isDisabled={saving}
                  onPress={() => {
                    model.restorePrevious(previous);
                    setComparing(false);
                  }}
                >
                  {translate('files:restorePrevious')}
                </Button>
              </ModalFooter>
            </ModalContent>
          </Modal>
        )}
        <Dropdown>
          <DropdownTrigger>
            <Tooltip content={translate('files:editorViewOptions')}>
              <button className="icon-button" aria-label={translate('files:editorViewOptions')}>
                <Icon name="more" width="16" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:editorViewOptions')}
            closeOnSelect={false}
            disabledKeys={[
              ...(saving ? ['reload'] : []),
              ...(demo ? ['download'] : []),
              ...(fontSize >= 24 ? ['zoomIn'] : []),
              ...(fontSize <= 10 ? ['zoomOut'] : []),
            ]}
            onAction={(key) => {
              if (key === 'reload') onReload(format.encoding);
              else if (key === 'download') onDownload();
              else if (key === 'wrap') setWrap(!wrap);
              else {
                const size = key === 'zoomIn' ? fontSize + 1 : fontSize - 1;
                preference('termquay.editor.font-size', String(size), () => setFontSize(size));
              }
            }}
          >
            <DropdownItem key="reload" closeOnSelect>
              {translate('files:reload')}
            </DropdownItem>
            <DropdownItem key="download" closeOnSelect>
              {translate('files:downloadCurrentContent')}
            </DropdownItem>
            <DropdownItem key="wrap" endContent={wrap ? '✓' : null} showDivider>
              {translate('files:wordWrap')}
            </DropdownItem>
            <DropdownItem key="zoomIn">{translate('files:increaseFontSize')}</DropdownItem>
            <DropdownItem key="zoomOut">{translate('files:decreaseFontSize')}</DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>
      {format.line_ending === 'mixed' && (
        <p className="editor-format-warning">
          {translate('files:mixedLineEndingsSelectLFOrCRLFBefore')}
        </p>
      )}
      <ErrorNotice message={error} onDismiss={() => setError('')} />
      <ErrorNotice message={languageError}>
        <button className="session-tool" onClick={() => setLanguageEpoch((value) => value + 1)}>
          {translate('files:reloadLanguage')}
        </button>
      </ErrorNotice>
      <div
        className="code-editor"
        ref={host}
        style={{ '--editor-font-size': `${fontSize}px` } as CSSProperties}
      />
      <div className="editor-status">
        <Tooltip content={path}>
          <span className="editor-path">{path}</span>
        </Tooltip>
        <SelectControl
          aria-label={translate('files:editingLanguage')}
          value={languageOverride}
          onChange={(event) => setLanguageOverride(event.target.value as EditorLanguageID | 'auto')}
        >
          <option value="auto">
            {translate('files:auto', {
              value1: editorLanguages().find(([id]) => id === mode)?.[1],
            })}
          </option>
          {editorLanguages().map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectControl>
        <Dropdown>
          <DropdownTrigger>
            <button
              className="editor-format-button"
              aria-label={translate('files:lineEndings')}
              disabled={saving}
            >
              {format.line_ending}
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:lineEndings')}
            selectedKeys={new Set([format.line_ending])}
            selectionMode="single"
            onAction={(value) => updateFormat({ line_ending: String(value) })}
          >
            {['LF', 'CRLF'].map((value) => (
              <DropdownItem key={value}>{value}</DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>
        <Dropdown>
          <DropdownTrigger>
            <button
              className="editor-encoding"
              aria-label={translate('files:fileEncoding')}
              disabled={saving}
            >
              {format.encoding}
              {format.bom && format.encoding === 'UTF-8' ? ' BOM' : ''}
              <Icon name="chevron" width="11" style={{ transform: 'rotate(90deg)' }} />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:fileEncodingActions')}
            onAction={(key) => {
              const [mode, encoding] = String(key).split(':');
              if (mode === 'open') onReload(encoding);
              else updateFormat({ encoding, bom: encoding === 'UTF-8' && format.bom });
            }}
          >
            <DropdownSection title={translate('files:reopenWithEncoding')} showDivider>
              {editorEncodings.map(([value, label]) => (
                <DropdownItem key={`open:${value}`}>{label}</DropdownItem>
              ))}
            </DropdownSection>
            <DropdownSection title={translate('files:saveWithEncoding')}>
              {editorEncodings.map(([value, label]) => (
                <DropdownItem key={`save:${value}`}>{label}</DropdownItem>
              ))}
            </DropdownSection>
          </DropdownMenu>
        </Dropdown>
        <output aria-label={translate('files:cursorPosition')}>
          {translate('files:cursorCoordinates', { line: position.line, column: position.column })}
        </output>
        <span className="editor-font-size">{fontSize}px</span>
      </div>
    </>
  );
}
