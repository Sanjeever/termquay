import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useState, type HTMLAttributes, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n';

type ModalProps = Pick<
  HTMLAttributes<HTMLDivElement>,
  'className' | 'aria-label' | 'onKeyDown' | 'onKeyDownCapture'
> & {
  children: ReactElement<HTMLAttributes<HTMLDivElement>>;
  isOpen: boolean;
  onClose?(): void;
  isDismissable?: boolean;
  isKeyboardDismissDisabled?: boolean;
  hideCloseButton?: boolean;
  closeButton?: ReactElement;
  size?: 'md' | 'lg' | '2xl' | '3xl' | '4xl' | '5xl';
  placement?: 'top';
  scrollBehavior?: 'inside';
  disableAnimation?: boolean;
};

function OpenDialog({
  children,
  isDismissable = true,
  isKeyboardDismissDisabled,
  hideCloseButton,
  closeButton,
  size = 'md',
  placement,
  disableAnimation,
  onClose,
  className,
  'aria-label': label,
  onKeyDown,
  onKeyDownCapture,
}: ModalProps) {
  useTranslation();
  // Dialogs are opened by commands and asynchronous events as well as buttons.
  const [opener] = useState(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement && active !== document.body ? active : null;
  });
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-shade" data-instant={disableAnimation}>
          <Dialog.Content
            {...children.props}
            className={className}
            aria-label={label}
            aria-describedby={children.props['aria-describedby']}
            aria-modal="true"
            data-open="true"
            data-size={size}
            data-placement={placement}
            data-instant={disableAnimation}
            onKeyDown={onKeyDown ?? children.props.onKeyDown}
            onKeyDownCapture={onKeyDownCapture ?? children.props.onKeyDownCapture}
            onEscapeKeyDown={(event) => {
              if (
                isKeyboardDismissDisabled ||
                event.isComposing ||
                onKeyDown ||
                onKeyDownCapture ||
                children.props.onKeyDownCapture
              ) {
                event.preventDefault();
              }
            }}
            onPointerDownOutside={(event) => {
              if (!isDismissable) event.preventDefault();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (
                opener?.isConnected &&
                opener.ownerDocument.activeElement === opener.ownerDocument.body
              ) {
                opener.focus({ preventScroll: true });
              }
            }}
          >
            {children.props.children}
            {onClose && !hideCloseButton && (
              <Dialog.Close asChild className="dialog-close">
                {closeButton ?? (
                  <button type="button" aria-label={t('common:close')}>
                    <X size={16} aria-hidden />
                  </button>
                )}
              </Dialog.Close>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Modal(props: ModalProps) {
  return props.isOpen ? <OpenDialog {...props} /> : null;
}

export function ModalContent({ children }: HTMLAttributes<HTMLDivElement>) {
  return <>{children}</>;
}

export function ModalHeader(props: HTMLAttributes<HTMLElement>) {
  return (
    <Dialog.Title asChild>
      <header {...props} />
    </Dialog.Title>
  );
}

export function ModalBody({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`dialog-body ${className}`} />;
}

export function ModalFooter(props: HTMLAttributes<HTMLElement>) {
  return <footer {...props} />;
}
