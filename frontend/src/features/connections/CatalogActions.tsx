import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import {
  Button,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  DropdownSection,
} from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import {
  SetConnectionPreference,
  ClearRecentConnections,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import Icon from '../../components/Icon';
import { type CatalogSort } from './catalog';
import type { ConnectionCatalogViews } from './useConnectionCatalog';

export default function CatalogActions({
  connections,
  preferences,
  onEdit,
  onReload,
  onMultiHost,
  busy,
  loading,
  demo,
  shownColumns,
  view,
  sort,
  setSort,
  descending,
  setDescending,
  setSelection,
  setMoveOpen,
  setCredentialTargets,
  setError,
  working,
  visible,
  selectedSet,
  selectedIDs,
  selectedConnection,
  sortBy,
}: ConnectionCatalogViews['catalogActions']) {
  async function preference(id: string, favorite: boolean, environment: string) {
    if (demo) return;
    setError('');
    try {
      await SetConnectionPreference(id, favorite, environment);
      onReload();
    } catch (e) {
      setError(e);
    }
  }
  return (
    <div className="catalog-actions">
      <span className="catalog-result-count" role="status">
        {translate('connections:resultCount', {
          visible: visible.length,
          total: connections.length,
        })}
      </span>
      {onMultiHost &&
        selectedIDs.length > 0 &&
        selectedIDs.every((id) =>
          connections.some((connection) => connection.id === id && connection.protocol === 'ssh'),
        ) && (
          <Button
            size="sm"
            variant="light"
            isDisabled={busy || demo}
            onPress={() => onMultiHost(selectedIDs)}
          >
            {translate('connections:multiHostOperations')}
          </Button>
        )}
      {selectedConnection ? (
        <>
          <Button
            size="sm"
            variant="light"
            isDisabled={busy || demo}
            onPress={() => onEdit(selectedConnection)}
          >
            {translate('connections:edit')}
          </Button>
          <Button
            size="sm"
            variant="light"
            isDisabled={demo}
            aria-pressed={!!preferences[selectedConnection.id]?.favorite}
            onPress={() =>
              void preference(
                selectedConnection.id,
                !preferences[selectedConnection.id]?.favorite,
                preferences[selectedConnection.id]?.environment || '',
              )
            }
          >
            {preferences[selectedConnection.id]?.favorite
              ? translate('connections:removeFromFavorites')
              : translate('connections:favorites')}
          </Button>
        </>
      ) : selectedIDs.length > 1 ? (
        <div className="catalog-batch">
          <label>
            <input
              type="checkbox"
              aria-label={translate('connections:selectAllVisibleConnections')}
              checked={!!visible.length && selectedIDs.length === visible.length}
              onChange={(e) => setSelection(e.target.checked ? visible.map((c) => c.id) : [])}
            />
            {translate('connections:selected')}
            {selectedIDs.length} {translate('connections:items')}
          </label>
          <Button
            size="sm"
            variant="light"
            isDisabled={working || demo}
            onPress={() => setMoveOpen(true)}
          >
            {translate('connections:moveToGroup')}
          </Button>
          <Button
            size="sm"
            variant="light"
            isDisabled={working || demo || selectedIDs.length > 256}
            onPress={() =>
              setCredentialTargets(
                connections.filter((connection) => selectedSet.has(connection.id)),
              )
            }
          >
            {translate('connections:reuseCredentials')}
          </Button>
          <Tooltip content={translate('connections:deselect')}>
            <button
              className="icon-button"
              aria-label={translate('connections:deselect')}
              onClick={() => setSelection([])}
            >
              <Icon name="close" width="14" />
            </button>
          </Tooltip>
        </div>
      ) : null}
      <Dropdown>
        <DropdownTrigger>
          <Tooltip content={translate('connections:listOptions')}>
            <button className="icon-button" aria-label={translate('connections:listOptions')}>
              <Icon name="sort" width="16" />
            </button>
          </Tooltip>
        </DropdownTrigger>
        <DropdownMenu
          aria-label={translate('connections:listOptions')}
          disabledKeys={demo ? ['clear'] : []}
          onAction={(key) => {
            if (key === 'recent') {
              setSort('recent');
              setDescending(false);
            }
            if (key === 'clear' && !demo)
              void ClearRecentConnections()
                .then(onReload)
                .catch((e) => setError(e));
            if (key !== 'recent' && key !== 'clear') sortBy(key as CatalogSort);
          }}
        >
          <DropdownSection>
            {shownColumns
              .filter(({ id }) => id !== 'status')
              .map(({ id, label }) => (
                <DropdownItem key={id} endContent={sort === id ? (descending ? '↑' : '↓') : null}>
                  {translate('connections:sortBy', {
                    value1: translate(label),
                    value2:
                      sort === id && !descending
                        ? translate('connections:descending')
                        : translate('connections:ascending'),
                  })}
                </DropdownItem>
              ))}
          </DropdownSection>
          <DropdownItem key="recent" endContent={sort === 'recent' ? '✓' : null}>
            {translate('connections:sortByRecentConnections')}
          </DropdownItem>
          <DropdownItem key="clear" className={view === 'recent' ? '' : 'hidden'}>
            {translate('connections:clearRecentConnections')}
          </DropdownItem>
        </DropdownMenu>
      </Dropdown>
      <Tooltip content={translate('connections:refreshConnections')}>
        <button
          className="icon-button"
          disabled={loading || demo}
          aria-label={translate('connections:refreshConnections')}
          onClick={onReload}
        >
          <Icon name="refresh" width="15" />
        </button>
      </Tooltip>
    </div>
  );
}
