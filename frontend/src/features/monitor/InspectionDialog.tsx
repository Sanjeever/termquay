import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';

import PortInspection from './PortInspection';
import ProcessInspection from './ProcessInspection';
import ServiceInspection from './ServiceInspection';
import WindowsInspection from './WindowsInspection';
import type { RemoteEnvironment } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';

export type Navigation = {
  onAttached?(): void;
  onDirectory?(path: string): void;
  onFile?(path: string): Promise<void>;
  onService(unit: string): void;
};

export default function InspectionDialog({
  windows,
  target,
  workspace,
  initialOrder,
  initialUnit = '',
  onDirectory,
  onFile,
  onClose,
}: {
  workspace: string;
  windows?: RemoteEnvironment;
  target?: string;
  initialOrder: 'cpu' | 'memory' | 'services';
  initialUnit?: string;
  onDirectory?(path: string): void;
  onFile?(path: string): Promise<void>;
  onClose(): void;
}) {
  useTranslation();
  const [tab, setTab] = useState<'services' | 'processes' | 'ports'>(
    initialOrder === 'services' ? 'services' : 'processes',
  );
  const [service, setService] = useState(initialUnit);
  function openDirectory(path: string) {
    onDirectory?.(path);
    onClose();
  }
  async function openFile(path: string) {
    await onFile?.(path);
    onClose();
  }
  function openService(unit: string) {
    setService(unit);
    setTab('services');
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      scrollBehavior="inside"
      className="app-dialog linux-inspection-dialog"
    >
      <ModalContent>
        <ModalHeader>{translate('monitor:processesServicesAndPorts')}</ModalHeader>
        <ModalBody className="inspection-body">
          <div
            className="protocol-filters"
            role="group"
            aria-label={translate('monitor:diagnosticType')}
          >
            <button aria-pressed={tab === 'processes'} onClick={() => setTab('processes')}>
              {translate('monitor:processes2')}
            </button>
            <button
              aria-pressed={tab === 'services'}
              onClick={() => {
                setService('');
                setTab('services');
              }}
            >
              {translate('monitor:service')}
            </button>
            <button aria-pressed={tab === 'ports'} onClick={() => setTab('ports')}>
              {translate('monitor:ports')}
            </button>
          </div>
          {windows && (
            <WindowsInspection
              key={tab}
              workspace={workspace}
              environment={windows}
              target={target || workspace}
              tab={tab}
              initialOrder={initialOrder === 'memory' ? 'memory' : 'cpu'}
              onDirectory={onDirectory ? openDirectory : undefined}
            />
          )}
          {!windows && tab === 'ports' && (
            <PortInspection
              workspace={workspace}
              onDirectory={onDirectory ? openDirectory : undefined}
              onService={openService}
            />
          )}
          {!windows && tab !== 'ports' && (
            <>
              {tab === 'processes' ? (
                <ProcessInspection
                  onAttached={onClose}
                  workspace={workspace}
                  initialOrder={initialOrder === 'memory' ? 'memory' : 'cpu'}
                  onDirectory={onDirectory ? openDirectory : undefined}
                  onFile={onFile ? openFile : undefined}
                  onService={openService}
                />
              ) : (
                <ServiceInspection
                  key={service}
                  workspace={workspace}
                  initialUnit={service}
                  onDirectory={onDirectory ? openDirectory : undefined}
                  onFile={onFile ? openFile : undefined}
                  onService={openService}
                />
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {translate('monitor:close')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
