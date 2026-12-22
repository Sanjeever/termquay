import Modal from '../../components/Modal';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import {
  ReadDiagnosticSnapshot,
  DeleteDiagnosticSnapshot,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import SelectControl from '../../components/SelectControl';

import SnapshotDetails from './SnapshotDetails';

import useDiagnosticSnapshots from './useDiagnosticSnapshots';
export default function DiagnosticSnapshotsDialog(
  props: Parameters<typeof useDiagnosticSnapshots>[0],
) {
  const model = useDiagnosticSnapshots(props);
  const {
    targets,
    onClose,
    workspace,
    setWorkspace,
    options,
    setOptions,
    services,
    setServices,
    logs,
    setLogs,
    items,
    setItems,
    snapshot,
    busy,
    error,
    saved,
    setSaved,
    deleting,
    setDeleting,
    pending,
    operation,
    show,
    capture,
  } = model;

  return (
    <Modal
      isOpen
      size="5xl"
      className="app-dialog"
      scrollBehavior="inside"
      isDismissable={!busy}
      onClose={() => {
        pending.current?.cancel();
        onClose();
      }}
    >
      <ModalContent>
        <ModalHeader>{translate('monitor:diagnosticSnapshots')}</ModalHeader>
        <ModalBody>
          <div className="file-compare-sides">
            <label className="form-field">
              {translate('monitor:collectionHost')}
              <SelectControl
                value={workspace}
                disabled={busy}
                onChange={(event) => setWorkspace(event.target.value)}
              >
                <option value="">{translate('monitor:selectAConnectedSSHWorkspace')}</option>
                {targets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.name}
                  </option>
                ))}
              </SelectControl>
            </label>
            <label className="form-field">
              {translate('monitor:savedSnapshots')}
              <SelectControl
                value={saved && snapshot ? snapshot.info.id : ''}
                disabled={busy}
                onChange={(event) => {
                  if (event.target.value)
                    void operation(ReadDiagnosticSnapshot(event.target.value), (value) =>
                      show(value, true),
                    );
                }}
              >
                <option value="">{translate('monitor:selectLocalSnapshot')}</option>
                {[...items].reverse().map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {new Date(item.time).toLocaleString(currentLocale())}
                  </option>
                ))}
              </SelectControl>
            </label>
          </div>
          <details open={!snapshot}>
            <summary>{translate('monitor:collectionContents')}</summary>
            <div className="button-row">
              {(
                [
                  ['system', translate('monitor:systemAndResources')],
                  ['file_systems', translate('monitor:filesystems')],
                  ['processes', translate('monitor:processArguments')],
                  ['ports', translate('monitor:listeningPorts')],
                  ['containers', translate('monitor:dockerContainers')],
                ] as const
              ).map(([name, label]) => (
                <label key={name} className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={options[name]}
                    disabled={busy}
                    onChange={(event) => setOptions({ ...options, [name]: event.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
            {options.containers && (
              <label className="form-field">
                Docker socket
                <input
                  value={options.docker_socket}
                  disabled={busy}
                  maxLength={4096}
                  onChange={(event) =>
                    setOptions({ ...options, docker_socket: event.target.value })
                  }
                />
              </label>
            )}
            <div className="file-compare-sides">
              <label className="form-field">
                {translate('monitor:serviceNamesOnePerLineUpTo8')}
                <textarea
                  rows={3}
                  value={services}
                  maxLength={2048}
                  disabled={busy}
                  onChange={(event) => setServices(event.target.value)}
                />
              </label>
              <label className="form-field">
                {translate('monitor:absoluteLogPathsOnePerLineUpTo')}
                <textarea
                  rows={3}
                  value={logs}
                  maxLength={32768}
                  disabled={busy}
                  onChange={(event) => setLogs(event.target.value)}
                />
              </label>
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={options.service_logs}
                disabled={busy}
                onChange={(event) => setOptions({ ...options, service_logs: event.target.checked })}
              />
              {translate('monitor:includeRecentLogsForSelectedServices')}
            </label>
            <Button
              size="sm"
              isLoading={busy}
              isDisabled={busy || !targets.some((target) => target.id === workspace)}
              onPress={capture}
            >
              {translate('monitor:collectSnapshot')}
            </Button>
          </details>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <SnapshotDetails model={model} />
          {deleting && snapshot && (
            <section className="inspection-detail">
              <p>
                {translate('monitor:removeLocalEncryptedSnapshot')}
                {snapshot.info.name}”？
              </p>
              <div className="button-row">
                <Button size="sm" variant="light" onPress={() => setDeleting(false)}>
                  {translate('monitor:cancel')}
                </Button>
                <Button
                  size="sm"
                  color="danger"
                  isDisabled={busy}
                  onPress={() =>
                    void operation(DeleteDiagnosticSnapshot(snapshot.info.id), () => {
                      setItems((previous) =>
                        previous.filter((item) => item.id !== snapshot.info.id),
                      );
                      setSaved('');
                      setDeleting(false);
                    })
                  }
                >
                  {translate('monitor:remove')}
                </Button>
              </div>
            </section>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            variant="light"
            onPress={() => {
              pending.current?.cancel();
              onClose();
            }}
          >
            {busy ? translate('monitor:cancelAndClose') : translate('monitor:close')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
