import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import SelectControl from '../../components/SelectControl';
import {
  Button,
  Input,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from '../../components/ui';
import {
  DeleteConnection,
  DuplicateConnection,
  SaveGroup,
  DeleteGroup,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import ImportConnectionsDialog from './ImportConnectionsDialog';
import CredentialAssignDialog from './CredentialAssignDialog';
import type { ConnectionCatalogViews } from './useConnectionCatalog';

export default function CatalogDialogs({
  groups,
  onReload,
  group,
  setGroup,
  setSelected,
  moveOpen,
  setMoveOpen,
  credentialTargets,
  setCredentialTargets,
  error,
  setError,
  groupDialog,
  setGroupDialog,
  deleting,
  setDeleting,
  working,
  setWorking,
  importOpen,
  setImportOpen,
  duplicating,
  setDuplicating,
  includeCredentials,
  setIncludeCredentials,
  selectedIDs,
  move,
}: ConnectionCatalogViews['catalogDialogs']) {
  return (
    <>
      <Modal
        isOpen={moveOpen}
        onClose={() => {
          if (!working) {
            setMoveOpen(false);
            setError('');
          }
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {translate('connections:move')}
            {selectedIDs.length} {translate('connections:connections')}
          </ModalHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void move(selectedIDs, String(new FormData(e.currentTarget).get('target') || ''));
            }}
          >
            <ModalBody>
              <label className="form-field">
                {translate('connections:destinationGroup')}
                <SelectControl name="target" disabled={working}>
                  <option value="">{translate('connections:ungrouped')}</option>
                  {groups.map((g) => (
                    <option value={g.id} key={g.id}>
                      {g.name}
                    </option>
                  ))}
                </SelectControl>
              </label>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                isDisabled={working}
                onPress={() => {
                  setMoveOpen(false);
                  setError('');
                }}
              >
                {translate('connections:cancel')}
              </Button>
              <Button type="submit" color="primary" isLoading={working}>
                {translate('connections:move2')}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
      {importOpen && (
        <ImportConnectionsDialog onClose={() => setImportOpen(false)} onImported={onReload} />
      )}
      {credentialTargets && (
        <CredentialAssignDialog
          connections={credentialTargets}
          onChanged={onReload}
          onClose={() => setCredentialTargets(undefined)}
        />
      )}
      <Modal
        isOpen={!!duplicating}
        onClose={() => {
          if (!working) {
            setDuplicating(undefined);
            setError('');
          }
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('connections:copyConfiguration')}</ModalHeader>
          <ModalBody>
            <p>{duplicating?.name}</p>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={includeCredentials}
                onChange={(e) => setIncludeCredentials(e.target.checked)}
                disabled={working || !duplicating?.credential_id}
              />
              {translate('connections:includeSavedCredentials')}
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={working}
              onPress={() => {
                setDuplicating(undefined);
                setError('');
              }}
            >
              {translate('connections:cancel')}
            </Button>
            <Button
              color="primary"
              isLoading={working}
              onPress={async () => {
                if (!duplicating) return;
                setWorking(true);
                try {
                  const copy = await DuplicateConnection(duplicating.id, includeCredentials);
                  setSelected(copy.id);
                  setDuplicating(undefined);
                  onReload();
                } catch (e) {
                  setError(e);
                } finally {
                  setWorking(false);
                }
              }}
            >
              {translate('connections:copy')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!groupDialog}
        onClose={() => {
          if (!working) {
            setGroupDialog(undefined);
            setError('');
          }
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {groupDialog?.value
              ? translate('connections:editGroup')
              : translate('connections:newGroup')}
          </ModalHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setWorking(true);
              try {
                await SaveGroup({
                  id: groupDialog?.value?.id || '',
                  name: String(data.get('name')),
                  parent_id: String(data.get('parent')),
                  sort_order: groupDialog?.value?.sort_order ?? groups.length,
                });
                onReload();
                setGroupDialog(undefined);
              } catch (e) {
                setError(e);
              } finally {
                setWorking(false);
              }
            }}
          >
            <ModalBody>
              <Input
                name="name"
                label={translate('connections:groupName')}
                labelPlacement="outside"
                placeholder={translate('connections:groupName')}
                defaultValue={groupDialog?.value?.name}
                isRequired
                autoFocus
              />
              <label className="form-field">
                {translate('connections:parentGroup')}
                <SelectControl name="parent" defaultValue={groupDialog?.value?.parent_id || ''}>
                  <option value="">{translate('connections:rootGroup')}</option>
                  {groups
                    .filter((g) => g.id !== groupDialog?.value?.id)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </SelectControl>
              </label>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                onPress={() => {
                  setGroupDialog(undefined);
                  setError('');
                }}
                isDisabled={working}
              >
                {translate('connections:cancel')}
              </Button>
              <Button type="submit" color="primary" isLoading={working}>
                {translate('connections:save')}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!deleting}
        onClose={() => {
          if (!working) {
            setDeleting(undefined);
            setError('');
          }
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {deleting?.group
              ? translate('connections:deleteGroup')
              : translate('connections:deleteConnection')}
          </ModalHeader>
          <ModalBody>
            <p>{translate('connections:confirmDeleteNamed', { name: deleting?.name })}</p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={working}
              onPress={() => {
                setDeleting(undefined);
                setError('');
              }}
            >
              {translate('connections:cancel')}
            </Button>
            <Button
              color="danger"
              isLoading={working}
              onPress={async () => {
                if (!deleting) return;
                setWorking(true);
                try {
                  await (deleting.group ? DeleteGroup(deleting.id) : DeleteConnection(deleting.id));
                  if (group === deleting.id) setGroup('');
                  setDeleting(undefined);
                  setError('');
                  onReload();
                } catch (e) {
                  setError(e);
                } finally {
                  setWorking(false);
                }
              }}
            >
              {translate('connections:delete')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
