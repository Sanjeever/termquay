import { useEffect, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { GetAIActivity } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { AIActivity } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { errorMessage } from '../../lib/errors';
import { t } from '../../i18n';

export function activityLabel(state?: string) {
  if (state === 'awaiting_approval') return t('ai:awaitingApproval');
  if (state === 'awaiting_answer') return t('ai:askOperator');
  if (state === 'compressing') return t('ai:compactingEarlierContext');
  return state === 'running' ? t('ai:processing') : '';
}

export function useAIActivity(enabled: boolean) {
  const [activity, setActivity] = useState<AIActivity>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    let generation = 0;
    function refresh() {
      const id = ++generation;
      GetAIActivity()
        .then((next) => {
          if (id !== generation) return;
          setError('');
          setActivity((prev) =>
            prev?.job === next.job &&
            JSON.stringify(prev.sessions) === JSON.stringify(next.sessions)
              ? prev
              : next,
          );
        })
        .catch((reason) => {
          if (id === generation) setError(errorMessage(reason));
        });
    }
    const off = [Events.On('ai:changed', refresh), Events.On('ai:job', refresh)];
    refresh();
    return () => {
      generation++;
      off.forEach((remove) => remove());
      setActivity(undefined);
      setError('');
    };
  }, [enabled]);
  const sessions = enabled ? activity?.sessions : null;
  const count = Object.keys(sessions ?? {}).length + Number(enabled && !!activity?.job);
  const states = Object.values(sessions ?? {});
  const approvals = states.filter((state) => state === 'awaiting_approval').length;
  const answers = states.filter((state) => state === 'awaiting_answer').length;
  return { sessions, count, approvals, answers, error };
}
