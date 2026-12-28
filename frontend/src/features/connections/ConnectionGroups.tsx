import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import { FolderMinus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import type { Group } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import Icon from '../../components/Icon';
import type { ConnectionCatalogViews } from './useConnectionCatalog';

export default function ConnectionGroups({
  groups,
  demo,
  view,
  group,
  dropTarget,
  setDropTarget,
  setError,
  setGroupDialog,
  setDeleting,
  working,
  scopes,
  scope,
  moveGroup,
  dragOver,
  drop,
}: ConnectionCatalogViews['connectionGroups']) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [groupMenu, setGroupMenu] = useState('');
  const groupChildren = useMemo(() => {
    const children = new Map<string, Group[]>();
    for (const group of groups) {
      const siblings = children.get(group.parent_id) || [];
      siblings.push(group);
      children.set(group.parent_id, siblings);
    }
    for (const siblings of children.values()) siblings.sort((a, b) => a.sort_order - b.sort_order);
    return children;
  }, [groups]);
  function tree(parent: string, depth = 0): React.ReactNode {
    return (groupChildren.get(parent) || []).map((g) => (
      <div key={g.id}>
        <div
          draggable={!working && !demo}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.setData('application/x-termquay-group', g.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => dragOver(e, g.id)}
          onDragLeave={() => setDropTarget('')}
          onDrop={(e) => drop(e, g.id)}
          className={`group-row ${group === g.id ? 'selected' : ''} ${dropTarget === g.id ? 'drop-target' : ''}`}
          style={{ paddingLeft: 8 + depth * 12 }}
          onContextMenu={(e) => {
            e.preventDefault();
            scope('all', g.id);
            if (!demo) setGroupMenu(g.id);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || demo) return;
            if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
              e.preventDefault();
              setGroupMenu(g.id);
            }
          }}
        >
          {groupChildren.has(g.id) ? (
            <button
              className="group-expand"
              aria-label={translate('connections:group', {
                value1: collapsed.includes(g.id)
                  ? translate('connections:expand')
                  : translate('connections:collapse'),
                value2: g.name,
              })}
              aria-expanded={!collapsed.includes(g.id)}
              onClick={() =>
                setCollapsed((prev) =>
                  prev.includes(g.id) ? prev.filter((id) => id !== g.id) : [...prev, g.id],
                )
              }
            >
              <Icon
                name="chevron"
                width="11"
                height="11"
                style={{ transform: collapsed.includes(g.id) ? undefined : 'rotate(90deg)' }}
              />
            </button>
          ) : (
            <span className="group-expand" aria-hidden="true" />
          )}
          <Tooltip content={g.name}>
            <button
              className="group-name"
              aria-current={group === g.id ? 'page' : undefined}
              onClick={() => scope('all', g.id)}
            >
              <Icon name="files" width="15" height="15" />
              <span>{g.name}</span>
            </button>
          </Tooltip>
          <Dropdown
            isOpen={groupMenu === g.id}
            onOpenChange={(open) => setGroupMenu(open ? g.id : '')}
          >
            <DropdownTrigger>
              <button
                className="icon-button row-menu"
                disabled={working || demo}
                aria-label={translate('connections:groupActions', { value1: g.name })}
              >
                <Icon name="more" width="14" />
              </button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('connections:groupActions', { value1: g.name })}
              onAction={(key) => {
                if (demo) return;
                setError('');
                const siblings = groups
                  .filter((s) => s.parent_id === g.parent_id)
                  .sort((a, b) => a.sort_order - b.sort_order);
                const index = siblings.findIndex((s) => s.id === g.id);
                if (key === 'edit') setGroupDialog({ value: g });
                if (key === 'root') void moveGroup(g.id, '');
                if (key === 'up' && index > 0)
                  void moveGroup(g.id, g.parent_id, siblings[index - 1].id);
                if (key === 'down' && index < siblings.length - 1)
                  void moveGroup(g.id, g.parent_id, siblings[index + 2]?.id || '');
                if (key === 'delete') setDeleting({ id: g.id, name: g.name, group: true });
              }}
            >
              <DropdownItem key="edit">
                {translate('connections:editChangeParentGroup')}
              </DropdownItem>
              <DropdownItem key="root" isDisabled={!g.parent_id}>
                {translate('connections:moveToRoot')}
              </DropdownItem>
              <DropdownItem
                key="up"
                isDisabled={
                  groups
                    .filter((s) => s.parent_id === g.parent_id)
                    .sort((a, b) => a.sort_order - b.sort_order)[0]?.id === g.id
                }
              >
                {translate('connections:moveGroupUp')}
              </DropdownItem>
              <DropdownItem
                key="down"
                isDisabled={
                  groups
                    .filter((s) => s.parent_id === g.parent_id)
                    .sort((a, b) => a.sort_order - b.sort_order)
                    .slice(-1)[0]?.id === g.id
                }
              >
                {translate('connections:moveGroupDown')}
              </DropdownItem>
              <DropdownItem key="delete" color="danger">
                {translate('connections:deleteGroup')}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        </div>
        {!collapsed.includes(g.id) && tree(g.id, depth + 1)}
      </div>
    ));
  }
  return (
    <aside className="connection-groups" aria-label={translate('connections:connectionNavigation')}>
      <nav aria-label={translate('connections:connectionScope')}>
        {scopes.map(({ id: value, label, count, icon: ScopeIcon }) => (
          <button
            key={value}
            className={`group-filter ${!group && view === value ? 'selected' : ''}`}
            aria-current={!group && view === value ? 'page' : undefined}
            onClick={() => scope(value)}
          >
            <ScopeIcon size={16} strokeWidth={1.75} aria-hidden="true" />
            {label} <span>{count}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-heading">
        <h2>{translate('connections:groups')}</h2>
        <Tooltip content={translate('connections:newGroup')}>
          <button
            className="icon-button"
            aria-label={translate('connections:newGroup')}
            disabled={demo}
            onClick={() => {
              setError('');
              setGroupDialog({});
            }}
          >
            <Icon name="plus" width="16" />
          </button>
        </Tooltip>
      </div>
      <div className="group-tree">
        {tree('')}
        <button
          className={`group-filter ${group === 'ungrouped' ? 'selected' : ''}`}
          aria-current={group === 'ungrouped' ? 'page' : undefined}
          onClick={() => scope('all', 'ungrouped')}
        >
          <FolderMinus size={15} strokeWidth={1.7} aria-hidden="true" />
          {translate('connections:ungrouped')}
        </button>
      </div>
    </aside>
  );
}
