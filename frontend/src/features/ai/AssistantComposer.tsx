import type useAssistantPanel from './useAssistantPanel';

import { t as translate } from '../../i18n/index.ts';
import Icon from '../../components/Icon';
import { ArrowUp, AtSign, Layers, Slash, Square } from 'lucide-react';
import { Button } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import { AIContext } from './AIContext';

export default function AssistantComposer({
  model,
}: {
  model: ReturnType<typeof useAssistantPanel>;
}) {
  const {
    workspace,
    visible,
    references,
    drafts,
    onAttach,
    onRemoveReference,
    ai,
    text,
    setText,
    attaching,
    setAttaching,
    mode,
    setMode,
    settings,
    profile,
    effort,
    setEffort,
    selected,
    levels,
    chooseProfile,
    resourceError,
    acceptTarget,
    input,
    running,
    targetChanged,
    skills,
    skill,
    completion,
    send,
  } = model;

  const activeMode = running ? ai.run?.mode : mode;
  return (
    <>
      <form
        className="ai-composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {attaching && !running && (
          <AIContext
            key={attaching}
            initialSource={attaching}
            workspace={workspace}
            drafts={drafts}
            onAttach={onAttach}
            onClose={() => {
              setAttaching('');
              input.current?.focus();
            }}
            onError={ai.setError}
          />
        )}
        {!!references.length && (
          <div
            className="ai-pending-references"
            aria-label={translate('ai:pendingTerminalReferences')}
          >
            {references.map((reference, index) => (
              <div className="ai-pending-reference" key={index}>
                <details>
                  <summary>
                    {reference.label ||
                      translate('ai:terminal', { value1: reference.terminal.slice(0, 8) })}
                  </summary>
                  <pre>{reference.text}</pre>
                </details>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={translate('ai:removeReference', { value1: index + 1 })}
                  onClick={() => onRemoveReference(index)}
                >
                  <Icon name="close" width="12" />
                </button>
              </div>
            ))}
          </div>
        )}
        {resourceError && (
          <div role="alert" className="ai-error">
            {resourceError}
          </div>
        )}
        {skill && !running && (
          <details className="ai-selected-skill">
            <summary>
              {translate('ai:skill')} · {skill.name}
            </summary>
            <p>{skill.description}</p>
            <pre>{skill.content}</pre>
          </details>
        )}
        {completion.menu}
        <textarea
          ref={input}
          aria-autocomplete="list"
          aria-controls={completion.controls}
          aria-activedescendant={completion.active}
          onBlur={completion.close}
          onClick={completion.close}
          disabled={ai.busy || !visible}
          aria-label={translate('ai:questionToSendToAI')}
          placeholder={translate('ai:askAboutThisHost')}
          rows={3}
          maxLength={32768}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            completion.update(event.currentTarget);
          }}
          onKeyDown={(event) => {
            if (completion.handleKey(event)) return;
            if (
              !running &&
              event.key === 'Enter' &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void send();
            }
          }}
        />
        <div className="ai-model-row">
          {running ? (
            <span>
              {ai.run?.model}
              {ai.run?.effort && ' · ' + levels[ai.run.effort]}
            </span>
          ) : (
            <>
              <SelectControl
                aria-label={translate('ai:profile')}
                title={selected?.endpoint}
                disabled={ai.busy}
                value={profile}
                onChange={(event) => chooseProfile(event.target.value)}
              >
                <option value="">{settings?.model}</option>
                {profile && !selected && (
                  <option disabled value={profile}>
                    {profile}
                  </option>
                )}
                {Object.entries(settings?.profiles ?? {}).map(([name, item]) => (
                  <option key={name} value={name}>
                    {name} · {item?.model}
                  </option>
                ))}
              </SelectControl>
              {selected && selected.protocol !== 'messages' && (
                <SelectControl
                  aria-label={translate('ai:effort')}
                  title={translate('ai:effortHint')}
                  disabled={ai.busy}
                  value={effort ?? 'inherit'}
                  onChange={(event) =>
                    setEffort(event.target.value === 'inherit' ? undefined : event.target.value)
                  }
                >
                  <option value="inherit">
                    {selected.effort
                      ? translate('ai:profileLevel', { level: levels[selected.effort] })
                      : translate('ai:autoEffort')}
                  </option>
                  {selected.effort && <option value="">{translate('ai:autoEffort')}</option>}
                  {Object.entries(levels).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </SelectControl>
              )}
            </>
          )}
        </div>
        {!running && profile && !selected && (
          <div role="alert" className="ai-error">
            {translate('ai:missingProfile')}
          </div>
        )}
        {activeMode === 'auto' && (
          <p role="status" className="ai-auto-warning">
            {translate('ai:modeAuto')}
          </p>
        )}
        <div className="ai-composer-actions">
          {!running && (
            <button
              type="button"
              className="icon-button"
              disabled={!skills.length}
              aria-label={translate('ai:browseSkills')}
              title={translate('ai:browseSkills')}
              onClick={() => completion.show('/skills ')}
            >
              <Layers size={14} />
            </button>
          )}
          {!running && (
            <button
              type="button"
              className="icon-button"
              aria-label={translate('ai:commands')}
              title={translate('ai:commands')}
              onClick={() => completion.show('/')}
            >
              <Slash size={14} />
            </button>
          )}
          {!running && (
            <button
              type="button"
              className="icon-button"
              aria-expanded={!!attaching}
              aria-label={translate('ai:source')}
              title={translate('ai:source')}
              onClick={() => (attaching ? setAttaching('') : completion.show('@'))}
            >
              <AtSign size={14} />
            </button>
          )}
          <SelectControl
            aria-label={translate('ai:mode')}
            value={activeMode}
            title={translate(
              activeMode === 'auto'
                ? 'ai:modeAuto'
                : activeMode === 'agent'
                  ? 'ai:modeAgent'
                  : 'ai:modeAsk',
            )}
            disabled={running || ai.busy}
            onChange={(event) => setMode(event.target.value)}
          >
            <option value="ask" title={translate('ai:modeAsk')}>
              {translate('ai:ask')}
            </option>
            <option value="agent" title={translate('ai:modeAgent')}>
              {translate('ai:agent')}
            </option>
            <option value="auto">{translate('ai:auto')}</option>
          </SelectControl>
          {running ? (
            <Button
              type="button"
              size="sm"
              variant="bordered"
              isIconOnly
              title={translate('ai:stop')}
              aria-label={translate('ai:stop')}
              isDisabled={ai.busy}
              onPress={() => void ai.stop()}
            >
              <Square size={12} aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              color="primary"
              isIconOnly
              title={translate('ai:send')}
              aria-label={translate('ai:send')}
              isDisabled={
                !visible ||
                !selected ||
                !!attaching ||
                completion.open ||
                ai.busy ||
                ai.loading ||
                (!text.trim() && !references.length) ||
                (targetChanged && !acceptTarget)
              }
            >
              <ArrowUp size={14} aria-hidden />
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
