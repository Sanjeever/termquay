import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
  const [path, setPath] = useState(initialPath);
  const [open, setOpen] = useState(false);
  if (open) return <RemoteLogDialog workspace={workspace} path={path} visible onClose={onClose} />;
  return (
    <Modal isOpen onClose={onClose} className="app-dialog">
      <ModalContent>
        <ModalHeader>{t('remoteLog')}</ModalHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setOpen(true);
          }}
        >
          <ModalBody>
            <p className="file-path">{target}</p>
            <label className="form-field">
              {t('absoluteLogPath')}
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
              {t('cancel')}
            </Button>
            <Button type="submit" color="primary">
              {t('open', { ns: 'files' })}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
