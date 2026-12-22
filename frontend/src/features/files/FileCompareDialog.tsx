import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import {
  ChooseComparisonFile,
  CopyRemoteFile,
  ReadRemoteFileEncoded,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Transfer } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { Document } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';

import ReadonlyDiffView from './ReadonlyDiffView';
import TransferBrowser from './TransferBrowser';

type Side = { workspace: string; path: string; encoding: string; document?: Document };
type Target = { id: string; name: string };

export default function FileCompareDialog({
  targets,
  initial,
  onTransfer,
  onClose,
  initialCompare = false,
}: {
  targets: Target[];
  initial?: string;
  onTransfer(transfer: Transfer): void;
  onClose(): void;
  initialCompare?: boolean;
}) {
  useTranslation();
  const [browsing, setBrowsing] = useState(!initialCompare);
  const [sides, setSides] = useState<[Side, Side]>([
    { workspace: initial || '', path: '', encoding: 'UTF-8' },
    { workspace: '', path: '', encoding: 'UTF-8' },
  ]);
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(false);
  const [overwrite, setOverwrite] = useState(false);
  const requests = useRef(new Set<{ cancel(): void }>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const activeRequests = requests.current;
    return () => {
      mounted.current = false;
      activeRequests.forEach((request) => request.cancel());
    };
  }, []);
  function update(index: number, value: Partial<Side>) {
    setSides(
      (previous) =>
        previous.map((side, i) =>
          i === index ? { ...side, ...value, document: undefined } : side,
        ) as [Side, Side],
    );
  }
  async function read(index: number) {
    const side = sides[index];
    setBusy(true);
    setError('');
    const request = side.workspace
      ? ReadRemoteFileEncoded(side.workspace, side.path, side.encoding)
      : ChooseComparisonFile(side.encoding);
    requests.current.add(request);
    try {
      const document = await request;
      if (mounted.current && document)
        setSides(
          (previous) =>
            previous.map((value, i) =>
              i === index ? { ...value, path: document.path, document } : value,
            ) as [Side, Side],
        );
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      requests.current.delete(request);
      if (mounted.current) setBusy(false);
    }
  }
  async function copy() {
    setBusy(true);
    setError('');
    const request = CopyRemoteFile(
      sides[0].workspace,
      sides[0].path,
      sides[1].workspace,
      sides[1].path,
      overwrite,
    );
    requests.current.add(request);
    try {
      const transfer = await request;
      if (mounted.current) {
        onTransfer(transfer);
        onClose();
      }
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      requests.current.delete(request);
      if (mounted.current) setBusy(false);
    }
  }
  if (browsing)
    return (
      <TransferBrowser
        targets={targets}
        initial={initial}
        onTransfer={onTransfer}
        onCompare={() => setBrowsing(false)}
        onClose={onClose}
      />
    );
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="5xl"
      className="app-dialog file-conflict-dialog"
      isDismissable={!busy}
    >
      <ModalContent>
        <ModalHeader>{translate('files:fileComparisonAndCopy')}</ModalHeader>
        <ModalBody>
          <Button size="sm" variant="light" isDisabled={busy} onPress={() => setBrowsing(true)}>
            {translate('files:backToFileManager')}
          </Button>
          <div className="file-compare-sides">
            {sides.map((side, index) => (
              <div key={index}>
                <label className="form-field">
                  {index === 0 ? translate('files:source') : translate('files:destination')}
                  <SelectControl
                    disabled={busy}
                    value={side.workspace}
                    onChange={(event) => update(index, { workspace: event.target.value, path: '' })}
                  >
                    <option value="">{translate('files:localFile')}</option>
                    {targets.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.name}
                      </option>
                    ))}
                  </SelectControl>
                </label>
                <label className="form-field">
                  {translate('files:filePath')}
                  <input
                    value={side.path}
                    readOnly={!side.workspace}
                    disabled={busy}
                    onChange={(event) => update(index, { path: event.target.value })}
                  />
                </label>
                <label className="form-field">
                  {translate('files:encoding')}
                  <SelectControl
                    disabled={busy}
                    value={side.encoding}
                    onChange={(event) => update(index, { encoding: event.target.value })}
                  >
                    {['UTF-8', 'GBK', 'GB18030'].map((encoding) => (
                      <option key={encoding}>{encoding}</option>
                    ))}
                  </SelectControl>
                </label>
                <Button
                  size="sm"
                  variant="light"
                  isDisabled={busy || (!!side.workspace && !side.path.startsWith('/'))}
                  onPress={() => void read(index)}
                >
                  {side.workspace ? translate('files:readFile') : translate('files:selectFile')}
                </Button>
              </div>
            ))}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <ReadonlyDiffView
            left={sides[0].document?.content}
            right={sides[1].document?.content}
            leftLabel={translate('files:leftFile')}
            rightLabel={translate('files:rightFile')}
          />
          {!!sides[0].workspace && !!sides[1].workspace && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                disabled={busy}
                checked={overwrite}
                onChange={(event) => setOverwrite(event.target.checked)}
              />
              {translate('files:allowOverwritingDestinationRegularFiles')}
            </label>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" isDisabled={busy} onPress={onClose}>
            {translate('files:close')}
          </Button>
          {!!sides[0].workspace && !!sides[1].workspace && (
            <Button
              color="primary"
              isLoading={busy}
              isDisabled={
                !sides.every((side) => side.path.startsWith('/')) ||
                !targets.some((target) => target.id === sides[0].workspace) ||
                !targets.some((target) => target.id === sides[1].workspace)
              }
              onPress={() => void copy()}
            >
              {translate('files:copySourceToDestination')}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
