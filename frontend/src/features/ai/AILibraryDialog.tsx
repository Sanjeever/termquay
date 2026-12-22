import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index';
import { parse } from 'yaml';
import Modal from '../../components/Modal';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import {
  GetAILibrary,
  SaveAILibrary,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  AIResource,
  AILibrary,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { errorMessage } from '../../lib/errors';

const empty: AIResource = { kind: 'note', name: '', description: '', content: '', builtin: false };

export default function AILibraryDialog({
  workspace,
  reply,
  onClose,
  onInsert,
}: {
  workspace: string;
  reply: string;
  onClose(): void;
  onInsert(text: string): void;
}) {
  useTranslation();
  const [library, setLibrary] = useState<AILibrary>();
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [discard, setDiscard] = useState(false);
  const original = library?.items?.find((r) => r.name === selected) ?? empty;
  const dirty = draft !== original;
  useEffect(() => {
    const request = GetAILibrary(workspace);
    request.then(setLibrary).catch((e) => setError(errorMessage(e)));
    return () => {
      void request.cancel();
    };
  }, [workspace]);
  function choose(resource = empty) {
    setSelected(resource.name);
    setDraft(resource);
    setConfirm(false);
    setDiscard(false);
    setError('');
  }
  async function save(remove = false) {
    if (!library) return;
    setBusy(true);
    try {
      if (!library.items) throw new Error(t('ai:libraryHelp'));
      const items = library.items.filter((r) => !r.builtin && r.name !== selected);
      if (!remove) items.push(draft);
      const result = await SaveAILibrary(workspace, { revision: library.revision, items });
      setLibrary(result);
      choose(remove ? empty : result.items?.find((r) => r.name === draft.name));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function importSkill(file: File) {
    try {
      if (file.size > 10240) throw new Error(t('ai:libraryHelp'));
      const content = await file.text();
      const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
      const metadata = header && parse(header[1]);
      if (typeof metadata?.name !== 'string' || typeof metadata.description !== 'string')
        throw new Error('SKILL.md: name, description');
      setDraft({
        kind: 'skill',
        name: metadata.name,
        description: metadata.description,
        content,
        builtin: false,
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  function close() {
    if (dirty && !discard) {
      setDiscard(true);
      return;
    }
    onClose();
  }
  return (
    <Modal
      isOpen
      onClose={close}
      isDismissable={!busy}
      className="app-dialog"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>{t('ai:library')}</ModalHeader>
        <ModalBody>
          <fieldset className="ai-library" disabled={busy || !library}>
            <SelectControl
              value={selected}
              aria-label={t('ai:library')}
              disabled={dirty}
              onChange={(e) => choose(library?.items?.find((r) => r.name === e.target.value))}
            >
              <option value="">{t('ai:newResource')}</option>
              {library?.items?.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} · {r.kind}
                </option>
              ))}
            </SelectControl>
            {!selected && !dirty && (
              <>
                <label>
                  {t('ai:importSkill')}
                  <input
                    type="file"
                    accept=".md"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void importSkill(file);
                    }}
                  />
                </label>
                {reply && (
                  <Button size="sm" onPress={() => setDraft({ ...empty, content: reply })}>
                    {t('ai:fromReply')}
                  </Button>
                )}
              </>
            )}
            <SelectControl
              value={draft.kind}
              aria-label={t('ai:resourceType')}
              disabled={draft.builtin}
              onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
            >
              <option value="skill">{t('ai:skill')}</option>
              <option value="note">{t('ai:note')}</option>
              <option value="prompt">{t('ai:prompt')}</option>
              <option value="mcp">MCP · HTTP</option>
            </SelectControl>
            <label>
              {t('ai:resourceName')}
              <input
                readOnly={draft.builtin}
                value={draft.name}
                placeholder="api-runbook"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              {t('ai:description')}
              <input
                readOnly={draft.builtin}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </label>
            <label>
              {t('ai:resourceText')}
              <textarea
                rows={9}
                readOnly={draft.builtin}
                value={draft.content}
                placeholder={draft.kind === 'mcp' ? 'https://example.org/mcp' : undefined}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              />
            </label>
            <small>{t('ai:libraryHelp')}</small>
          </fieldset>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          {selected && !draft.builtin && !dirty && (
            <Button
              color="danger"
              isDisabled={busy}
              onPress={() => (confirm ? void save(true) : setConfirm(true))}
            >
              {t(confirm ? 'ai:confirmRemove' : 'ai:delete2')}
            </Button>
          )}
          <Button variant="light" onPress={close} isDisabled={busy}>
            {t(discard ? 'ai:confirmDiscard' : 'ai:cancel')}
          </Button>
          {dirty && (
            <Button color="primary" onPress={() => void save()} isLoading={busy}>
              {t('ai:saveResource')}
            </Button>
          )}
          {selected && !dirty && draft.kind !== 'mcp' && (
            <Button
              color="primary"
              onPress={() =>
                onInsert(
                  draft.kind === 'prompt' || draft.kind === 'skill'
                    ? '/' + draft.kind + ':' + draft.name + ' '
                    : draft.content,
                )
              }
            >
              {t('ai:insert')}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
