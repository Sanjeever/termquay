import { useEffect, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index';
import { Plus, Square, Trash2, Play, ListChecks } from 'lucide-react';
import {
  ListAIJobs,
  StartAIJob,
  StopAIJob,
  DeleteAIJob,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { AIJob } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { Button } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import { errorMessage } from '../../lib/errors';
import useAISettings from './useAISettings';
import { activityLabel } from './useAIActivity';
import { AIText } from './AIConversation';
import '../../styles/agent-workspace.css';

export default function AgentWorkspace({
  onSettings,
  sessions,
  onSession,
  targets,
  visible,
}: {
  targets: { id: string; name: string; address: string }[];
  visible: boolean;
  onSettings(): void;
  sessions?: Record<string, string | undefined> | null;
  onSession?(id: string): void;
}) {
  const { i18n } = useTranslation();
  const { settings, error: settingsError } = useAISettings();
  const [jobs, setJobs] = useState<AIJob[]>([]);
  const [selected, setSelected] = useState<string>();
  const [ids, setIds] = useState<string[]>([]);
  const [prompt, setPrompt] = useState('');
  const [profile, setProfile] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [revision, setRevision] = useState(0);
  const job = jobs.find((j) => j.id === selected);
  const active = jobs.some((j) => j.state === 'running' || j.state === 'comparing');
  const running = job?.state === 'running' || job?.state === 'comparing';
  const ready = job?.steps?.every((s) => s.state === 'complete');
  const live = ids.filter((id) => targets.some((t) => t.id === id));
  const states: Record<string, string> = {
    running: t('ai:jobRunning'),
    comparing: t('ai:jobComparing'),
    pending: t('ai:jobWaiting'),
    interrupted: t('ai:jobInterrupted'),
    failed: t('ai:jobFailed'),
    stopped: t('ai:jobStopped'),
    complete: t('ai:jobDone'),
    review: t('ai:jobReviewState'),
  };
  useEffect(() => {
    if (!visible) return;
    let disposed = false;
    const off = Events.On('ai:job', () => setRevision((n) => n + 1));
    const request = ListAIJobs();
    request
      .then((value) => {
        if (disposed) return;
        setJobs(value ?? []);
        setSelected((prev) => prev ?? value?.[0]?.id);
      })
      .catch((e) => {
        if (!disposed) setError(errorMessage(e));
      });
    return () => {
      disposed = true;
      off();
      void request.cancel();
    };
  }, [visible, revision]);
  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      setRevision((n) => n + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function start(compare = false) {
    void act(async () => {
      if (!compare && live.length !== ids.length) throw new Error(t('ai:resumeHelp'));
      const result = await StartAIJob(
        job?.id ?? '',
        job ? '' : prompt,
        profile,
        compare ? [] : live,
        compare,
      );
      setSelected(result.id);
      setIds([]);
      setPrompt('');
    });
  }
  function show(id: string) {
    setSelected(id);
    setConfirm('');
    setIds([]);
    setError('');
  }
  const chooseHosts = (
    <fieldset className="agent-hosts" disabled={busy}>
      <legend>
        {t('ai:targets')} · {live.length}/8
      </legend>
      {!targets.length && <span className="muted">{t('ai:noTargets')}</span>}
      {targets.map((target) => (
        <label key={target.id}>
          <input
            type="checkbox"
            checked={ids.includes(target.id)}
            disabled={live.length >= 8 && !ids.includes(target.id)}
            onChange={(e) =>
              setIds(
                e.target.checked ? [...live, target.id] : live.filter((id) => id !== target.id),
              )
            }
          />
          {target.name} <span className="muted">{target.address}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <section className="agent-workspace" aria-label={t('ai:jobs')}>
      <aside>
        {targets
          .filter((target) => sessions?.[target.id])
          .map((target) => (
            <button
              className="agent-job-link"
              key={target.id}
              onClick={() => onSession?.(target.id)}
            >
              <span>{target.name}</span>
              <small>{activityLabel(sessions?.[target.id])}</small>
            </button>
          ))}
        <Button size="sm" variant="bordered" onPress={() => show('')}>
          <Plus size={14} />
          {t('ai:newJob')}
        </Button>
        <h2>{t('ai:jobHistory')}</h2>
        {jobs.map((item) => (
          <button
            className="agent-job-link"
            key={item.id}
            aria-current={item.id === selected}
            onClick={() => show(item.id)}
          >
            <span>{item.prompt}</span>
            <small>
              {states[item.state]} · {item.steps?.length} ·{' '}
              {new Date(item.created_at).toLocaleDateString(i18n.language)}
            </small>
          </button>
        ))}
      </aside>
      <section className="agent-job">
        {!settings?.enabled && (
          <div role="status">
            {settingsError || t('ai:jobDisabled')}
            <Button size="sm" variant="bordered" onPress={onSettings}>
              {t('common:openSettings')}
            </Button>
          </div>
        )}
        {!job ? (
          <>
            <h2>{t('ai:newJob')}</h2>
            <textarea
              aria-label={t('ai:jobPrompt')}
              placeholder={t('ai:jobPrompt')}
              rows={4}
              maxLength={4096}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
            {chooseHosts}
            <div className="agent-job-actions">
              <SelectControl
                aria-label={t('ai:profile')}
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
              >
                <option value="">{settings?.model || t('ai:defaultProfile')}</option>
                {Object.keys(settings?.profiles ?? {}).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </SelectControl>
              <Button
                color="primary"
                size="sm"
                isDisabled={!settings?.enabled || active || busy || !prompt.trim() || !live.length}
                onPress={() => start()}
              >
                <Play size={13} />
                {t('ai:startJob')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="agent-job-actions">
              <strong>{states[job.state]}</strong>
              <span className="muted">
                {job.model} · {job.endpoint}
              </span>
              {running ? (
                <Button
                  size="sm"
                  variant="bordered"
                  isDisabled={busy}
                  onPress={() =>
                    void act(async () => {
                      await StopAIJob(job.id);
                    })
                  }
                >
                  <Square size={12} />
                  {t('ai:stopJob')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  color="danger"
                  variant="light"
                  isDisabled={busy}
                  onPress={() => {
                    if (confirm !== job.id) {
                      setConfirm(job.id);
                      return;
                    }
                    void act(async () => {
                      await DeleteAIJob(job.id);
                      show('');
                    });
                  }}
                >
                  <Trash2 size={14} />
                  {t(confirm === job.id ? 'ai:confirmRemove' : 'ai:deleteJob')}
                </Button>
              )}
              {confirm === job.id && (
                <>
                  <span>{t('ai:deleteHelp')}</span>
                  <Button size="sm" onPress={() => setConfirm('')}>
                    {t('ai:cancel')}
                  </Button>
                </>
              )}
            </div>
            <h2>{job.prompt}</h2>
            {job.steps?.map((step) => (
              <details
                key={step.conversation_id}
                className="agent-investigation"
                open={!!step.result}
              >
                <summary>
                  {step.target} · {states[step.state]} {step.truncated && t('ai:jobTruncated')}
                </summary>
                {step.result && <AIText text={step.result} onError={setError} />}
              </details>
            ))}
            {job.error && (
              <p role="alert" className="error">
                {job.error}
              </p>
            )}
            {job.report && (
              <>
                <h2>{t('ai:report')}</h2>
                <AIText text={job.report} onError={setError} />
              </>
            )}
            {!running &&
              job.state !== 'complete' &&
              (ready ? (
                <>
                  <p>{t('ai:jobReview')}</p>
                  <Button
                    size="sm"
                    color="primary"
                    isDisabled={active || busy || !settings?.enabled}
                    onPress={() => start(true)}
                  >
                    <ListChecks size={14} />
                    {t('ai:compareJob')}
                  </Button>
                </>
              ) : (
                <>
                  <p>{t('ai:resumeHelp')}</p>
                  {chooseHosts}
                  <Button
                    size="sm"
                    isDisabled={busy || active || !live.length || !settings?.enabled}
                    onPress={() => start()}
                  >
                    {t('ai:resumeJob')}
                  </Button>
                </>
              ))}
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>
    </section>
  );
}
