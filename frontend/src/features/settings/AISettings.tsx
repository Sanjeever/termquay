import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import {
  GetAISettings,
  ListAIModels,
  SaveAISettings,
  TestAIConnection,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  AIConnectionTest,
  AISettingsUpdate,
  AISettings as Settings,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import SelectControl from '../../components/SelectControl';
import type { Model } from '../../../bindings/github.com/Sanjeever/termquay/internal/pi/models';

const examples: Record<string, string> = {
  chat_completions: 'https://api.openai.com/v1/chat/completions',
  messages: 'https://api.anthropic.com/v1/messages',
  responses: 'https://api.openai.com/v1/responses',
};

export default function AISettings() {
  useTranslation();
  const [draft, setDraft] = useState<AISettingsUpdate>();
  const [saved, setSaved] = useState<Settings>();
  const [profile, setProfile] = useState('');
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(false);
  function select(value: Settings, name: string, newProfile = false) {
    const selected = name ? value.profiles?.[name] : value;
    setProvider('');
    setSaved(value);
    setTest(undefined);
    setRemoving(false);
    setCreating(newProfile);
    setProfile(name);
    setHasKey(!newProfile && !!selected?.has_api_key);
    setDraft({
      enabled: value.enabled,
      confirm_exec: value.confirm_exec,
      protocol: newProfile ? 'chat_completions' : (selected?.protocol ?? 'chat_completions'),
      endpoint: newProfile ? '' : (selected?.endpoint ?? ''),
      model: newProfile ? '' : (selected?.model ?? ''),
      request_timeout_minutes: selected?.request_timeout_minutes ?? 10,
      effort: newProfile ? '' : selected?.effort,
      api_key: '',
      api_key_action: 'keep',
    });
    setDirty(newProfile);
  }
  const [hasKey, setHasKey] = useState(false);
  const [catalog, setCatalog] = useState<Model[]>([]);
  const [provider, setProvider] = useState('');
  const providers = [
    ...new Set(catalog.filter((m) => m.protocol === draft?.protocol).map((m) => m.provider)),
  ];
  const suggestions = catalog.filter(
    (m) => m.protocol === draft?.protocol && m.provider === provider,
  );
  const selectedModel = suggestions.find((m) => m.model === draft?.model);
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useMessageState('');
  const [test, setTest] = useState<AIConnectionTest>();
  useEffect(() => {
    let active = true;
    ListAIModels()
      .then((items) => {
        if (active) setCatalog(items ?? []);
      })
      .catch((e) => {
        if (active) setError(e);
      });
    GetAISettings()
      .then((value) => {
        if (active) {
          select(value, '');
        }
      })
      .catch((e) => {
        if (active) setError(e);
      });
    return () => {
      active = false;
    };
  }, [setError]);
  function update(value: Partial<AISettingsUpdate>) {
    setDraft((previous) => previous && { ...previous, ...value });
    setDirty(true);
    setTest(undefined);
  }
  async function save(remove = false) {
    if (!draft || busy) return;
    setBusy('save');
    setError('');
    try {
      const value = await SaveAISettings({ ...draft, profile, remove_profile: remove });
      select(value, remove ? '' : profile);
    } catch (e) {
      setError(e);
    } finally {
      setBusy('');
    }
  }
  async function probe() {
    if (!draft || busy) return;
    setBusy('test');
    setError('');
    setTest(undefined);
    try {
      setTest(await TestAIConnection({ ...draft, profile }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy('');
    }
  }
  const invalidName =
    creating &&
    (!profile.trim() ||
      profile !== profile.trim() ||
      Object.keys(saved?.profiles ?? {}).includes(profile));
  return (
    <section className="settings-section ai-settings">
      <h2>{translate('settings:aIAssistant')}</h2>
      {draft && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalidName) void save();
          }}
        >
          <fieldset disabled={!!busy}>
            {saved && (
              <div className="ai-settings-actions">
                <SelectControl
                  aria-label={translate('ai:profile')}
                  value={creating ? '' : profile}
                  disabled={dirty}
                  onChange={(event) => select(saved, event.target.value)}
                >
                  <option value="">{translate('ai:defaultProfile')}</option>
                  {Object.keys(saved.profiles ?? {}).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </SelectControl>
                {dirty ? (
                  <Button
                    size="sm"
                    type="button"
                    onPress={() => select(saved, creating ? '' : profile)}
                  >
                    {translate('ai:cancel')}
                  </Button>
                ) : (
                  <>
                    <Button type="button" size="sm" onPress={() => select(saved, '', true)}>
                      {translate('ai:addProfile')}
                    </Button>
                    {profile && (
                      <Button
                        type="button"
                        size="sm"
                        color="danger"
                        onPress={() => (removing ? void save(true) : setRemoving(true))}
                      >
                        {translate(removing ? 'ai:confirmRemove' : 'ai:removeProfile')}
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
            {creating && (
              <label>
                {translate('ai:profileName')}
                <input
                  required
                  maxLength={48}
                  value={profile}
                  aria-invalid={invalidName}
                  onChange={(e) => setProfile(e.target.value)}
                />
              </label>
            )}
            {!profile && !creating && (
              <label className="settings-row">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(event) => update({ enabled: event.target.checked })}
                />
                {translate('settings:enableAIAssistant')}
              </label>
            )}
            <label>
              {translate('settings:aPIType')}
              <SelectControl
                value={draft.protocol}
                onChange={(event) => {
                  setProvider('');
                  update({ protocol: event.target.value, effort: '' });
                }}
              >
                <option value="chat_completions">Chat Completions</option>
                <option value="messages">Messages</option>
                <option value="responses">Responses</option>
              </SelectControl>
            </label>
            <label>
              {translate('settings:requestURL')}
              <input
                type="url"
                value={draft.endpoint}
                placeholder={examples[draft.protocol]}
                onChange={(event) => update({ endpoint: event.target.value })}
                maxLength={4096}
                spellCheck={false}
              />
            </label>
            {providers.length > 0 && (
              <div className="ai-settings-actions">
                <SelectControl
                  aria-label={translate('ai:catalog')}
                  title={translate('ai:catalogHelp')}
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                >
                  <option value="">{translate('ai:catalog')}</option>
                  {providers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </SelectControl>
                {suggestions.length > 0 && (
                  <SelectControl
                    aria-label={translate('settings:modelName')}
                    value={selectedModel?.model ?? ''}
                    onChange={(e) => {
                      if (e.target.value) update({ model: e.target.value, effort: '' });
                    }}
                  >
                    <option value="">{translate('settings:modelName')}</option>
                    {suggestions.map((m) => (
                      <option key={m.model} value={m.model}>
                        {m.model}
                      </option>
                    ))}
                  </SelectControl>
                )}
              </div>
            )}
            {selectedModel && (
              <small className="muted">
                {translate('ai:catalogWindow', { count: selectedModel.context_window })}
                {selectedModel.reasoning ? ' · ' + translate('ai:catalogReasoning') : ''}
              </small>
            )}
            <label>
              {translate('settings:modelName')}
              <input
                value={draft.model}
                onChange={(event) => update({ model: event.target.value })}
                maxLength={256}
                spellCheck={false}
                autoComplete="off"
              />
            </label>
            <label>
              {translate('settings:modelTimeoutMinutes')}
              <input
                type="number"
                min={1}
                max={30}
                step={1}
                required
                value={draft.request_timeout_minutes ?? ''}
                onChange={(event) =>
                  update({
                    request_timeout_minutes:
                      event.target.value === '' ? null : Number(event.target.value),
                  })
                }
              />
            </label>
            {draft.protocol !== 'messages' && (
              <label>
                {translate('ai:effort')}
                <SelectControl
                  value={draft.effort ?? ''}
                  onChange={(e) => update({ effort: e.target.value })}
                >
                  <option value="">{translate('ai:defaultProfile')}</option>
                  <option value="low">{translate('ai:low')}</option>
                  <option value="medium">{translate('ai:medium')}</option>
                  <option value="high">{translate('ai:high')}</option>
                </SelectControl>
              </label>
            )}
            <div className="ai-key-row">
              <label>
                API Key
                <input
                  type="password"
                  value={draft.api_key}
                  placeholder={
                    hasKey && draft.api_key_action === 'keep'
                      ? translate('settings:savedLeaveBlankToKeep')
                      : translate('settings:optional')
                  }
                  onChange={(event) =>
                    update({
                      api_key: event.target.value,
                      api_key_action: event.target.value ? 'replace' : 'keep',
                    })
                  }
                  maxLength={8192}
                  autoComplete="new-password"
                />
              </label>
              {hasKey && (
                <Button
                  size="sm"
                  variant="light"
                  onPress={() =>
                    update({
                      api_key: '',
                      api_key_action: draft.api_key_action === 'clear' ? 'keep' : 'clear',
                    })
                  }
                >
                  {draft.api_key_action === 'clear'
                    ? translate('settings:undoRemoval')
                    : translate('settings:removeSavedKey')}
                </Button>
              )}
            </div>
            {!profile && !creating && (
              <label className="settings-row">
                <input
                  type="checkbox"
                  checked={draft.confirm_exec}
                  onChange={(event) => update({ confirm_exec: event.target.checked })}
                />
                {translate('settings:confirmBeforeExecutingShellCommands')}
              </label>
            )}
            <p className="muted">
              {translate('settings:questionsExplicitlyAttachedTerminalReferencesAndFilesAnd')}
            </p>
            <div className="ai-settings-actions">
              <Button
                type="submit"
                size="sm"
                color="primary"
                isDisabled={!dirty || invalidName}
                isLoading={busy === 'save'}
              >
                {dirty ? translate('settings:save') : translate('settings:saved')}
              </Button>
              <Button
                size="sm"
                variant="bordered"
                isLoading={busy === 'test'}
                isDisabled={invalidName}
                onPress={() => void probe()}
              >
                {translate('settings:testConnection')}
              </Button>
            </div>
          </fieldset>
        </form>
      )}
      {test && (
        <dl className="ai-test-results" aria-label={translate('settings:aIConnectionTestResults')}>
          <div>
            <dt>{translate('settings:textResponse')}</dt>
            <dd className={test.reply.ok ? '' : 'error'}>
              {test.reply.ok
                ? translate('settings:available')
                : errorMessage(eventError(test.reply))}
            </dd>
          </div>
          <div>
            <dt>{translate('settings:toolCallsAndContinuation')}</dt>
            <dd className={test.tools.ok ? '' : 'error'}>
              {test.tools.ok
                ? translate('settings:available')
                : errorMessage(eventError(test.tools))}
            </dd>
          </div>
        </dl>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
