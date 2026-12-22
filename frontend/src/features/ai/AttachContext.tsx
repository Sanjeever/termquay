import { createContext, useContext } from 'react';
import { Sparkles } from 'lucide-react';
import Tooltip from '../../components/Tooltip';
import { t } from '../../i18n';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';

export const AttachmentContext = createContext<{
  /** SSH instance displaying the referenced data. */
  workspace: string;
  attach(reference: Reference): void;
} | null>(null);

export default function AttachContext({
  label,
  read,
  kind = 'snapshot',
  disabled,
  afterAttach,
}: {
  label: string;
  read(): string;
  kind?: 'draft' | 'snapshot';
  disabled?: boolean;
  afterAttach?(): void;
}) {
  const context = useContext(AttachmentContext);
  if (!context) return null;
  const title = t('terminal:attachToAIConversation');
  return (
    <Tooltip content={title}>
      <button
        type="button"
        className="icon-button"
        disabled={disabled}
        aria-label={title}
        onClick={() => {
          const text = read();
          context.attach({ workspace: context.workspace, label, kind, terminal: '', text });
          afterAttach?.();
        }}
      >
        <Sparkles size={15} aria-hidden />
      </button>
    </Tooltip>
  );
}
