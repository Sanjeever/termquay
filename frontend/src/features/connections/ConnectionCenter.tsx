import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';

import { Button } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';
import { createPortal } from 'react-dom';
import ConnectionSidebar from './ConnectionSidebar';
import ConnectionLatency from './ConnectionLatency';
import ConnectionGroups from './ConnectionGroups';
import CatalogToolbar from './CatalogToolbar';
import ConnectionList from './ConnectionList';
import CatalogActions from './CatalogActions';
import CatalogDialogs from './CatalogDialogs';
import useConnectionCatalog, { type ConnectionCenterProps } from './useConnectionCatalog';

export default function ConnectionCenter(props: ConnectionCenterProps) {
  const catalog = useConnectionCatalog(props);
  const {
    dragOver,
    drop,
    loading,
    scopeName,
    latency,
    groupDialog,
    deleting,
    duplicating,
    moveOpen,
    error,
    setError,
    attempt,
    visible,
    loadError,
    onReload,
    filtered,
    group,
    view,
    clearFilters,
    connectionGroups,
    catalogToolbar,
    connectionList,
    catalogActions,
    catalogDialogs,
  } = catalog;
  const current = props.connections.find((c) => c.id === props.currentID);
  const latencyInfo =
    props.latencyHost && current && latency.measurements[current.id]
      ? createPortal(
          <ConnectionLatency
            name={current.name}
            measurement={latency.measurements[current.id]}
            onRefresh={() => latency.refresh(current.id)}
          />,
          props.latencyHost,
        )
      : null;
  if (props.sidebar) {
    const sidebar = <ConnectionSidebar catalog={catalog} options={props.sidebar} />;
    return (
      <>
        {latencyInfo}
        {props.sidebar.host ? createPortal(sidebar, props.sidebar.host) : sidebar}
      </>
    );
  }
  return (
    <div
      className="connection-center"
      onDragOver={(e) => {
        if ((e.target as HTMLElement).closest('.connection-groups')) dragOver(e, 'root');
      }}
      onDrop={(e) => {
        if ((e.target as HTMLElement).closest('.connection-groups')) drop(e, '');
      }}
    >
      {latencyInfo}
      {props.groupsVisible !== false && <ConnectionGroups {...connectionGroups} />}
      <section
        className="connection-catalog"
        aria-label={translate('connections:connectionList')}
        aria-busy={loading}
      >
        <h1 className="sr-only">{scopeName}</h1>
        <CatalogToolbar {...catalogToolbar} />
        {errorMessage(eventError(latency)) && (
          <p role="alert" className="error">
            {errorMessage(eventError(latency))}
          </p>
        )}
        {!groupDialog && !deleting && !duplicating && !moveOpen && (
          <ErrorNotice message={error} onDismiss={() => setError('')} />
        )}
        {attempt && !visible.some((connection) => connection.id === attempt.connectionID) && (
          <div className="catalog-attempt">{attempt.content}</div>
        )}
        <ConnectionList {...connectionList} />
        {loading ? (
          <p className="sidebar-empty" role="status">
            {translate('connections:readingConnections')}
          </p>
        ) : loadError ? (
          <div className="sidebar-empty">
            <p className="error">{translate('connections:couldNotReadConnections')}</p>
            <Button size="sm" variant="light" onPress={onReload}>
              {translate('connections:retry')}
            </Button>
          </div>
        ) : (
          visible.length === 0 && (
            <div className="sidebar-empty">
              <span>
                {filtered || group
                  ? translate('connections:noMatchingConnections')
                  : view === 'favorite'
                    ? translate('connections:noFavorites')
                    : view === 'recent'
                      ? translate('connections:noRecentConnections')
                      : view === 'opened'
                        ? translate('connections:noOpenedConnections')
                        : translate('connections:noConnections')}
              </span>
              {filtered && (
                <Button size="sm" variant="light" onPress={clearFilters}>
                  {translate('connections:clearFilters')}
                </Button>
              )}
            </div>
          )
        )}
        <CatalogActions {...catalogActions} />
      </section>
      <CatalogDialogs {...catalogDialogs} />
    </div>
  );
}
