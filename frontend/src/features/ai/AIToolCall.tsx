import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import type { EditProposal } from './AIContext';
import { Button } from '../../components/ui';
import type { ToolCall } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import type {
  AIMessage,
  AIToolResult,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';

const labels: Record<string, string> = {
  get complete() {
    return translate('ai:completed');
  },
  get rejected() {
    return translate('ai:denied');
  },
  get unknown() {
    return translate('ai:remoteStateUnknown');
  },
  get failed() {
    return translate('ai:failed');
  },
  get interrupted() {
    return translate('ai:interrupted');
  },
  get not_executed() {
    return translate('ai:notExecuted');
  },
};
const names: Record<string, string> = {
  get tool_search() {
    return translate('ai:toolSearch');
  },
  get ask_user() {
    return translate('ai:askOperator');
  },
  get propose_plan() {
    return translate('ai:planReview');
  },
  get mcp_search() {
    return translate('ai:mcpSearch');
  },
  get mcp_call() {
    return translate('ai:mcpCall');
  },
  get load_skill() {
    return translate('ai:skillRead');
  },
  get resource_snapshot() {
    return translate('ai:metrics');
  },
  get process_list() {
    return translate('ai:processes');
  },
  get process_inspect() {
    return translate('ai:processDetails');
  },
  get container_stats() {
    return translate('ai:stats');
  },
  get log_search() {
    return translate('ai:searchLogs');
  },
  get propose_edit() {
    return translate('ai:editProposal');
  },
  get file_list() {
    return translate('ai:listDirectory');
  },
  get file_read() {
    return translate('ai:readFile');
  },
  get service_list() {
    return translate('ai:queryServices');
  },
  get service_inspect() {
    return translate('ai:serviceDetails');
  },
  get service_logs() {
    return translate('ai:serviceLogs');
  },
  get port_list() {
    return translate('ai:listeningPorts');
  },
  get container_list() {
    return translate('ai:queryContainers');
  },
  get container_inspect() {
    return translate('ai:containerDetails');
  },
  get container_logs() {
    return translate('ai:containerLogs');
  },
  get exec() {
    return translate('ai:executeShellCommand');
  },
};

export function ToolResult({ result }: { result: AIToolResult }) {
  useTranslation();
  let text = result.data === 'null' ? '' : result.data;
  let hasMore = false;
  if (result.exit_code === undefined && text) {
    try {
      const data = JSON.parse(text);
      hasMore = typeof data?.next_offset === 'number';
      text = JSON.stringify(data, null, 2);
    } catch {
      /* 旧记录或普通文本按原文展示。 */
    }
  }
  const status = [
    result.exit_code !== undefined ? translate('ai:exitCode', { value1: result.exit_code }) : '',
    result.truncated
      ? hasMore
        ? translate('ai:moreResultsAvailable')
        : translate('ai:outputTruncated')
      : '',
    result.status_unknown ? translate('ai:remoteStateUnknown') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="ai-tool-result">
      {text && <pre>{text}</pre>}
      {result.stderr && <pre className="error">{result.stderr}</pre>}
      {status && <p className="muted">{status}</p>}
      {errorMessage(eventError(result)) && (
        <p className="error">{errorMessage(eventError(result))}</p>
      )}
      {(result.stdout_base64 || result.stderr_base64) && (
        <details>
          <summary>{translate('ai:rawOutputBase64')}</summary>
          {result.stdout_base64 && (
            <pre aria-label={translate('ai:rawStdoutBytes')}>{result.stdout_base64}</pre>
          )}
          {result.stderr_base64 && (
            <pre aria-label={translate('ai:rawStderrBytes')}>{result.stderr_base64}</pre>
          )}
        </details>
      )}
    </div>
  );
}

export default function AIToolCall({
  call,
  result,
  shell,
  pending,
  active,
  executing,
  busy,
  onDecide,
  onReview,
}: {
  call: ToolCall;
  result?: AIMessage;
  shell?: string;
  pending: boolean;
  active: boolean;
  executing?: boolean;
  busy: boolean;
  onDecide(approved: boolean, answer?: string): void;
  onReview?(proposal: EditProposal): void;
}) {
  useTranslation();
  let script = '';
  const [answer, setAnswer] = useState('');
  const question = call.name === 'ask_user';
  const plan = call.name === 'propose_plan';
  let proposal: EditProposal | undefined;
  let prompt = '';
  if (question || plan || call.name === 'propose_edit') {
    try {
      const args = JSON.parse(call.arguments);
      if (question || plan) prompt = question ? args.question : args.plan;
      if (call.name === 'propose_edit' && result?.state === 'complete' && result.result) {
        const { path, revision, encoding } = JSON.parse(result.result.data);
        if (
          typeof path === 'string' &&
          typeof revision === 'string' &&
          typeof encoding === 'string' &&
          typeof args.before === 'string' &&
          typeof args.after === 'string'
        ) {
          proposal = { path, revision, encoding, before: args.before, after: args.after };
        }
      }
    } catch {
      // Invalid calls remain visible as raw arguments below.
      prompt = call.arguments;
    }
  }
  let timeout = 0;
  if (call.name === 'exec') {
    try {
      const args = JSON.parse(call.arguments);
      script = args.script;
      timeout = args.timeout_seconds;
    } catch {
      /* 后端会拒绝无效参数。 */
    }
  }
  const interpreter = shell || result?.result?.shell;
  return (
    <div
      className={`ai-tool-call${pending ? ' pending' : ''}`}
      data-state={result?.state || (pending ? 'pending' : executing ? 'running' : 'waiting')}
    >
      <details open={pending || (!!result && result.state !== 'complete') || undefined}>
        <summary>
          <span>{names[call.name] || call.name}</span>
          {!!result?.elapsed_ms && (
            <span className="ai-duration">
              {translate('ai:duration', { seconds: (result.elapsed_ms / 1000).toFixed(2) })}
            </span>
          )}
          <span className="muted">
            {result
              ? labels[result.state] || result.state
              : pending
                ? translate(question ? 'ai:needsAction' : 'ai:awaitingApproval')
                : active
                  ? translate(executing ? 'ai:awaitingResult' : 'ai:jobWaiting')
                  : translate('ai:interruptedExecutionWasNotResumed')}
          </span>
        </summary>
        {pending && call.name.startsWith('mcp_') && <pre>{shell}</pre>}
        {script ? (
          <>
            <pre className="ai-script">{script}</pre>
            <span className="muted">
              {translate('ai:timeout')}
              {timeout} {translate('ai:seconds')}
              {interpreter === 'powershell'
                ? 'Windows PowerShell'
                : interpreter === 'sh'
                  ? 'sh'
                  : translate('ai:separateShell')}
            </span>
          </>
        ) : (
          <pre>{typeof prompt === 'string' && prompt ? prompt : call.arguments}</pre>
        )}
        {result?.result && <ToolResult result={result.result} />}
      </details>
      {proposal && onReview && (
        <Button
          size="sm"
          variant="bordered"
          onPress={() => {
            if (proposal) onReview(proposal);
          }}
        >
          {translate('ai:reviewEdit')}
        </Button>
      )}
      {pending && question && (
        <textarea
          aria-label={translate('ai:answer')}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={4096}
        />
      )}
      {pending && (
        <div className="ai-approval-actions">
          <Button size="sm" variant="light" isDisabled={busy} onPress={() => onDecide(false)}>
            {translate('ai:deny')}
          </Button>
          <Button
            size="sm"
            variant="bordered"
            isDisabled={busy || (question && !answer.trim())}
            onPress={() => (question ? onDecide(true, answer) : onDecide(true))}
          >
            {translate(question ? 'ai:answer' : plan ? 'ai:acceptPlan' : 'ai:approveExecution')}
          </Button>
        </div>
      )}
    </div>
  );
}
