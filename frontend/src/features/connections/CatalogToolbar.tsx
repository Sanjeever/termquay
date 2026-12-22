import Modal from '../../components/Modal';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import SelectControl from '../../components/SelectControl';
import { useEffect, useState } from 'react';
import {
  GetConnectionFilters,
  SaveConnectionFilters,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { ConnectionFilter } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import {
  Button,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  Input,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  PopoverTrigger,
  PopoverContent,
} from '../../components/ui';
import { Dropdown, Popover } from '../../components/Popover';
import Icon from '../../components/Icon';
import type { ConnectionCatalogViews } from './useConnectionCatalog';

export default function CatalogToolbar({
  preferences,
  onNew,
  busy,
  loading,
  loadError,
  localTerminalAction,
  demo,
  search,
  setSearch,
  protocol,
  setProtocol,
  environment,
  setEnvironment,
  tag,
  setTag,
  view,
  group,
  error,
  setError,
  setImportOpen,
  clearFilters,
  scope,
}: ConnectionCatalogViews['catalogToolbar']) {
  const [filters, setFilters] = useState<ConnectionFilter[]>([]);
  const [filterName, setFilterName] = useState('');
  const [savingFilter, setSavingFilter] = useState(false);
  const [filterLoaded, setFilterLoaded] = useState(false);
  const [saveFilterOpen, setSaveFilterOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const selectedTags = tag.split(',').filter(Boolean);
  const environmentLabel = (
    {
      production: translate('connections:production'),
      staging: translate('connections:staging'),
      development: translate('connections:development'),
    } as Record<string, string>
  )[environment];
  const tags = [...new Set(Object.values(preferences).flatMap((value) => value?.tags || []))].sort(
    (a, b) => a.localeCompare(b, currentLocale()),
  );
  useEffect(() => {
    if (demo || loading || loadError) return;
    let ended = false;
    const request = GetConnectionFilters();
    request
      .then((values) => {
        if (!ended) {
          setFilters(values || []);
          setFilterLoaded(true);
        }
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [demo, loading, loadError, setError]);
  async function saveFilters(next: ConnectionFilter[]) {
    setSavingFilter(true);
    setError('');
    try {
      await SaveConnectionFilters(next);
      setFilters(next);
      setSaveFilterOpen(false);
    } catch (e) {
      setError(e);
    } finally {
      setSavingFilter(false);
    }
  }
  return (
    <>
      <div className="catalog-toolbar">
        <Input
          aria-label={translate('connections:searchConnections')}
          placeholder={translate('connections:searchConnections')}
          size="sm"
          value={search}
          onValueChange={setSearch}
          startContent={<Icon name="search" width="14" />}
          isClearable
          onClear={() => setSearch('')}
        />
        <div className="catalog-filters">
          <div
            className="protocol-filters"
            role="group"
            aria-label={translate('connections:protocolFilter')}
          >
            {['all', 'ssh', 'rdp'].map((value) => (
              <button
                key={value}
                aria-pressed={protocol === value}
                onClick={() => setProtocol(value)}
              >
                {value === 'all' ? translate('connections:all') : value.toUpperCase()}
              </button>
            ))}
          </div>
          <Popover isOpen={filtersOpen} onOpenChange={setFiltersOpen} placement="bottom-start">
            <PopoverTrigger>
              <button className="session-tool" aria-expanded={filtersOpen}>
                <Icon name="filter" width="15" />
                {translate('connections:filters')}
                {(environment || selectedTags.length > 0) && (
                  <span>{(environment ? 1 : 0) + selectedTags.length}</span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent className="catalog-filter-panel">
              <SelectControl
                aria-label={translate('connections:environmentFilter')}
                value={environment}
                onChange={(event) => setEnvironment(event.target.value)}
              >
                <option value="">{translate('connections:allEnvironments')}</option>
                <option value="production">{translate('connections:production')}</option>
                <option value="staging">{translate('connections:staging')}</option>
                <option value="development">{translate('connections:development')}</option>
              </SelectControl>
              <SelectControl
                aria-label={translate('connections:addTagFilter')}
                value=""
                onChange={(event) => {
                  if (event.target.value && !selectedTags.includes(event.target.value))
                    setTag([...selectedTags, event.target.value].join(','));
                }}
              >
                <option value="">{translate('connections:tagFilter')}</option>
                {tags
                  .filter((value) => !selectedTags.includes(value))
                  .map((value) => (
                    <option key={value}>{value}</option>
                  ))}
              </SelectControl>
              {!!filters.length && (
                <SelectControl
                  aria-label={translate('connections:savedFilters')}
                  value=""
                  disabled={demo || savingFilter}
                  onChange={(event) => {
                    const item = filters.find((value) => value.name === event.target.value);
                    if (item) {
                      scope(item.view, item.group);
                      setProtocol(item.protocol);
                      setEnvironment(item.environment);
                      setTag((item.tags || []).join(','));
                      setSearch(item.search);
                      setFilterName(item.name);
                    }
                  }}
                >
                  <option value="">{translate('connections:savedFilters')}</option>
                  {filters.map((item) => (
                    <option key={item.name}>{item.name}</option>
                  ))}
                </SelectControl>
              )}
              {view === 'opened' ? (
                <span className="muted">{translate('connections:openedFilterTransient')}</span>
              ) : (
                <Button
                  size="sm"
                  variant="light"
                  isDisabled={demo || !filterLoaded || savingFilter}
                  onPress={() => {
                    setFiltersOpen(false);
                    setSaveFilterOpen(true);
                  }}
                >
                  {translate('connections:saveFilter')}
                </Button>
              )}
            </PopoverContent>
          </Popover>
        </div>
        <Button size="sm" variant="light" isDisabled={busy || demo} onPress={() => onNew(true)}>
          {translate('connections:quickConnect')}
        </Button>
        <div className="catalog-create">
          {localTerminalAction}
          <Button size="sm" color="primary" isDisabled={busy || demo} onPress={() => onNew(false)}>
            <Icon name="plus" width="14" />
            {translate('connections:newConnection')}
          </Button>
          <Dropdown>
            <DropdownTrigger>
              <Tooltip content={translate('connections:importConnections')}>
                <button
                  className="icon-button"
                  disabled={busy || demo}
                  aria-label={translate('connections:importConnections')}
                >
                  <Icon name="chevron" width="13" style={{ transform: 'rotate(90deg)' }} />
                </button>
              </Tooltip>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('connections:importConnections')}
              items={[{ id: 'import', name: translate('connections:importConnections') }]}
              onAction={(key) => {
                if (demo) return;
                if (key === 'import') setImportOpen(true);
              }}
            >
              {(item) => <DropdownItem key={item.id}>{item.name}</DropdownItem>}
            </DropdownMenu>
          </Dropdown>
        </div>
      </div>
      {(environment || tag || protocol !== 'all') && (
        <div className="catalog-active-filters" aria-label={translate('connections:activeFilters')}>
          {protocol !== 'all' && (
            <button
              className="filter-chip"
              aria-label={translate('connections:removeFilter', {
                value1: protocol.toUpperCase(),
              })}
              onClick={() => setProtocol('all')}
            >
              {protocol.toUpperCase()}
              <Icon name="close" width="12" />
            </button>
          )}
          {environment && (
            <button
              className="filter-chip"
              aria-label={translate('connections:removeFilter', { value1: environmentLabel })}
              onClick={() => setEnvironment('')}
            >
              {environmentLabel}
              <Icon name="close" width="12" />
            </button>
          )}
          {selectedTags.map((value) => (
            <button
              key={value}
              className="filter-chip"
              aria-label={translate('connections:removeTagFilter', { value1: value })}
              onClick={() => setTag(selectedTags.filter((item) => item !== value).join(','))}
            >
              {value}
              <Icon name="close" width="12" />
            </button>
          ))}
          <button className="session-tool" onClick={clearFilters}>
            {translate('connections:clearFilters')}
          </button>
        </div>
      )}
      {saveFilterOpen && (
        <Modal
          isOpen
          onClose={() => !savingFilter && setSaveFilterOpen(false)}
          className="app-dialog"
        >
          <ModalContent>
            <ModalHeader>{translate('connections:saveCurrentFilter')}</ModalHeader>
            <ModalBody>
              <Input
                label={translate('connections:name')}
                value={filterName}
                onValueChange={setFilterName}
                maxLength={128}
                isDisabled={savingFilter}
              />
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                isDisabled={savingFilter}
                onPress={() => setSaveFilterOpen(false)}
              >
                {translate('connections:cancel')}
              </Button>
              {filters.some((item) => item.name === filterName.trim()) && (
                <Button
                  color="danger"
                  variant="light"
                  isDisabled={savingFilter}
                  onPress={() =>
                    void saveFilters(filters.filter((item) => item.name !== filterName.trim()))
                  }
                >
                  {translate('connections:deleteThisFilter')}
                </Button>
              )}
              <Button
                color="primary"
                isLoading={savingFilter}
                isDisabled={!filterName.trim()}
                onPress={() =>
                  void saveFilters([
                    ...filters.filter((item) => item.name !== filterName.trim()),
                    {
                      name: filterName.trim(),
                      view,
                      group,
                      protocol,
                      environment,
                      tags: selectedTags,
                      search,
                    },
                  ])
                }
              >
                {translate('connections:save')}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </>
  );
}
