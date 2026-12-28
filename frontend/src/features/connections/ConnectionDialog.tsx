import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import {
  Button,
  Input,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from '../../components/ui';
import ConnectionDiagnostics from './ConnectionDiagnostics';
import ConnectionEndpointFields, {
  ConnectionIdentity,
  ConnectionProtocol,
} from './ConnectionEndpointFields';
import { useLayoutEffect } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Zap } from 'lucide-react';
import ConnectionAuthFields from './ConnectionAuthFields';
import ConnectionOptions from './ConnectionOptions';

import useConnectionForm from './useConnectionForm';
export default function ConnectionDialog(props: Parameters<typeof useConnectionForm>[0]) {
  const model = useConnectionForm(props);
  const {
    temporary,
    busy,
    connectionError,
    connectionSteps,
    onClose,
    onCancel,
    error,
    saved,
    saving,
    stored,
    quickAddress,
    setQuickAddress,
    targetReady,
    setTargetReady,
    parsing,
    form,
    parseAddress,
    submit,
  } = model;

  useLayoutEffect(() => {
    if (temporary && targetReady)
      form.current?.querySelector<HTMLInputElement>('input[name="host"]')?.focus();
  }, [temporary, targetReady, form]);

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!saving) {
          onCancel();
          onClose();
        }
      }}
      isDismissable={!busy && !saving}
      isKeyboardDismissDisabled={saving}
      size="lg"
      className="app-dialog connection-dialog"
      scrollBehavior="inside"
    >
      <ModalContent>
        <div className="connection-dialog__heading">
          <ModalHeader>
            {temporary && <Zap size={17} aria-hidden="true" />}
            {temporary
              ? translate('connections:quickConnect')
              : saved
                ? translate('connections:editConnection')
                : translate('connections:newConnection')}
          </ModalHeader>
          {targetReady && <ConnectionProtocol model={model} />}
        </div>
        <ModalBody>
          <form
            ref={form}
            id="connection-dialog-form"
            className="connection-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (temporary && !targetReady) void parseAddress();
              else void submit(temporary ? 'connect' : 'both');
            }}
          >
            {temporary && !targetReady && (
              <>
                <div className="quick-address">
                  <Input
                    autoFocus
                    label={translate('connections:addressOrSSHCommand')}
                    labelPlacement="outside"
                    placeholder="user@host:22 / ssh -p 22 -l user host"
                    value={quickAddress}
                    onValueChange={setQuickAddress}
                    isDisabled={busy || saving || parsing}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void parseAddress();
                      }
                    }}
                  />
                </div>
                <Button
                  className="manual-connection"
                  size="sm"
                  variant="light"
                  isDisabled={busy || saving || parsing}
                  onPress={() => setTargetReady(true)}
                >
                  {translate('connections:enterSSHRDPManually')}
                  <ChevronRight size={14} aria-hidden="true" />
                </Button>
              </>
            )}
            <fieldset className="connection-target" hidden={!targetReady} disabled={!targetReady}>
              <ConnectionEndpointFields model={model} />
              <ConnectionAuthFields model={model} />
              {!temporary && <ConnectionIdentity model={model} />}
              <ConnectionOptions model={model} />
            </fieldset>
            {stored && connectionError && (
              <p className="muted">
                {translate('connections:configurationSavedConnectionDidNotSucceed')}
              </p>
            )}
            {(error || connectionError) && (
              <p role="alert" className="error">
                {error || connectionError}
              </p>
            )}
            {!!connectionSteps.length && (
              <details>
                <summary>
                  {translate('connections:connectionDiagnostics')}
                  {busy && ` · ${connectionSteps[connectionSteps.length - 1]?.stage}`}
                </summary>
                <ConnectionDiagnostics steps={connectionSteps} busy={busy} />
              </details>
            )}
          </form>
        </ModalBody>
        <ModalFooter>
          {temporary && targetReady && (
            <Button
              className="manual-connection"
              variant="light"
              isDisabled={busy || saving}
              onPress={() => setTargetReady(false)}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              {translate('connections:parseSSHAddress')}
            </Button>
          )}
          {temporary && (
            <span className="temporary-label">{translate('connections:temporaryConnection')}</span>
          )}
          <Button
            variant="light"
            isDisabled={saving}
            onPress={() => {
              onCancel();
              onClose();
            }}
          >
            {busy ? translate('connections:cancelConnection') : translate('connections:cancel')}
          </Button>
          {!temporary && (
            <Button
              variant="bordered"
              isDisabled={busy || saving}
              onPress={() => void submit('save')}
            >
              {translate('connections:save')}
            </Button>
          )}
          <Button
            color="primary"
            type="submit"
            form="connection-dialog-form"
            isDisabled={!targetReady && !quickAddress.trim()}
            isLoading={busy || saving || parsing}
          >
            {!targetReady
              ? translate('connections:parse')
              : temporary
                ? translate('connections:connect')
                : translate('connections:saveAndConnect')}
            {!targetReady && <ArrowRight size={14} aria-hidden="true" />}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
