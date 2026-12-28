import type useDockerWorkspace from './useDockerWorkspace';
import { stateLabel } from './useDockerWorkspace';

import { t as translate } from '../../i18n/index.ts';
import ErrorNotice from '../../components/ErrorNotice';
import Icon from '../../components/Icon';
import { Input } from '../../components/ui';
import ResizeHandle from '../../components/layout/ResizeHandle';

export default function ContainerList({ model }: { model: ReturnType<typeof useDockerWorkspace> }) {
  const {
    workspace,
    socket,
    containers,
    selected,
    filter,
    setFilter,
    stateFilter,
    setStateFilter,
    sidebarWidth,
    setSidebarWidth,
    listBusy,
    listError,
    consoles,
    completedAction,
    chooseContainer,
    groups,
  } = model;

  return (
    <>
      <aside className="docker-sidebar" aria-label={translate('docker:dockerContainers')}>
        <div className="docker-filters">
          <Input
            type="search"
            aria-label={translate('docker:filter')}
            placeholder={translate('docker:searchContainers')}
            value={filter}
            onValueChange={setFilter}
            startContent={<Icon name="search" width="14" />}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && filter && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.stopPropagation();
                setFilter('');
              }
            }}
          />
          <div className="protocol-filters" role="group" aria-label={translate('docker:state')}>
            {(['all', 'running', 'stopped'] as const).map((state) => (
              <button
                key={state}
                aria-pressed={stateFilter === state}
                onClick={() => setStateFilter(state)}
              >
                {state === 'all' ? translate('common:all') : translate(`docker:${state}`)}
              </button>
            ))}
          </div>
        </div>
        <ErrorNotice
          message={
            listError &&
            completedAction?.target.id === workspace &&
            completedAction.socket === socket
              ? translate('docker:containerOperationCompletedButStateRefreshFailed') + listError
              : listError
          }
        />
        <div className="docker-container-list" aria-busy={listBusy}>
          {Array.from(groups, ([project, items]) => (
            <details key={project} open className="docker-project">
              <summary>
                <Icon name="chevron" width="13" />
                {project}
                <span>{items.length}</span>
              </summary>
              {items.map((item) => (
                <button
                  key={item.id}
                  className="docker-container-row"
                  aria-pressed={selected?.id === item.id}
                  onClick={() => chooseContainer(item.id)}
                >
                  <span className="docker-container-name">
                    {item.name}
                    {consoles.some(
                      (console) =>
                        console.target.id === workspace &&
                        console.socket === socket &&
                        console.container === item.id,
                    ) && <Icon name="terminal" width="13" />}
                  </span>
                  <span className="docker-container-image" title={item.image}>
                    {item.image}
                  </span>
                  <span className="docker-container-state" data-running={item.state === 'running'}>
                    {stateLabel(item.state)}
                  </span>
                </button>
              ))}
            </details>
          ))}
          {!listBusy && !listError && !groups.size && (
            <p className="docker-list-empty">
              {translate(containers.length ? 'docker:noMatches' : 'docker:noContainers')}
            </p>
          )}
          {listBusy && !containers.length && (
            <p className="docker-list-empty" role="status">
              {translate('docker:loadingContainers')}
            </p>
          )}
        </div>
      </aside>
      <ResizeHandle
        label={translate('docker:resizeContainerList')}
        value={sidebarWidth}
        min={200}
        max={420}
        onChange={setSidebarWidth}
      />
    </>
  );
}
