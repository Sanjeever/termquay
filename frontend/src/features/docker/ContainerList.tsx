import type useDockerWorkspace from './useDockerWorkspace';
import { stateLabel } from './useDockerWorkspace';

import { t as translate } from '../../i18n/index.ts';
import ErrorNotice from '../../components/ErrorNotice';
import Icon from '../../components/Icon';
import SelectControl from '../../components/SelectControl';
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
          <input
            type="search"
            aria-label={translate('docker:filter')}
            placeholder={translate('docker:searchContainers')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <SelectControl
            aria-label={translate('docker:state')}
            value={stateFilter}
            onChange={(event) => setStateFilter(event.target.value)}
          >
            <option value="all">{translate('docker:allStates')}</option>
            <option value="running">{translate('docker:running')}</option>
            <option value="stopped">{translate('docker:stopped')}</option>
          </SelectControl>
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
