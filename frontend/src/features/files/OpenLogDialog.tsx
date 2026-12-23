import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { t as translate } from '../../i18n';
import Modal from '../../components/Modal';
import { Button, ModalBody, ModalContent, ModalHeader, ModalFooter } from '../../components/ui';
import RemoteLogDialog from './RemoteLogDialog';

export default function OpenLogDialog({
  workspace,
  target,
  initialPath,
  onClose,
}: {
  workspace: string;
  target: string;
  initialPath: string;
  onClose(): void;
}) {
  useTranslation();
  const [path, setPath] = useState(initialPath);
  const [open, setOpen] = useState(false);
  if (open) return <RemoteLogDialog workspace={workspace} path={path} visible onClose={onClose} />;
  return (
    <Modal isOpen onClose={onClose} className="app-dialog">
      <ModalContent>
        <ModalHeader>{translate('common:remoteLog')}</ModalHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(true);
          }}
        >
          <ModalBody>
            <p className="file-path">{target}</p>
            <label className="form-field">
              {translate('common:absoluteLogPath')}
              <input
                autoFocus
                required
                pattern="/.+"
                maxLength={4096}
                value={path}
                onChange={(event) => setPath(event.target.value)}
              />
            </label>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose}>
              {translate('common:cancel')}
            </Button>
            <Button type="submit" color="primary">
              {translate('files:open')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
