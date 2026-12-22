import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check } from 'lucide-react';
import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react';

type DropdownProps = {
  children: ReactNode;
  isOpen?: boolean;
  onOpenChange?(open: boolean): void;
  onClose?(): void;
  placement?: 'bottom-start';
};

const DropdownContext = createContext<Pick<DropdownProps, 'placement' | 'onClose'>>({});

export function Dropdown({ children, isOpen, onOpenChange, onClose, placement }: DropdownProps) {
  return (
    <DropdownContext.Provider value={{ placement, onClose }}>
      <Menu.Root open={isOpen} onOpenChange={onOpenChange}>
        {children}
      </Menu.Root>
    </DropdownContext.Provider>
  );
}

export function DropdownTrigger({ children }: { children: ReactElement }) {
  return <Menu.Trigger asChild>{children}</Menu.Trigger>;
}

type Actions = {
  disabledKeys?: string[];
  closeOnSelect?: boolean;
  onAction?(value: string): void;
  selectedKeys?: ReadonlySet<string>;
  selectionMode?: 'single';
};

type Entries<T> =
  | { items: readonly T[]; children(item: T): ReactElement }
  | { items?: undefined; children: ReactNode };

type Item = {
  value?: string;
  children: ReactNode;
  startContent?: ReactNode;
  endContent?: ReactNode;
  description?: ReactNode;
  className?: string;
  'aria-label'?: string;
  title?: string;
  textValue?: string;
  color?: 'danger';
  isDisabled?: boolean;
  showDivider?: boolean;
  closeOnSelect?: boolean;
  onPress?(): void;
};

const MenuContext = createContext<Actions>({});

function entries<T>(props: Entries<T>) {
  const children = props.items ? props.items.map(props.children) : props.children;
  // Read each original key before React prefixes or escapes keys in nested arrays.
  return Children.map(children, (child) => {
    if (!isValidElement<Item>(child) || child.type !== DropdownItem) return child;
    if (child.props.className === 'hidden') return null;
    if (child.key == null && child.props.value == null)
      throw new Error('Menu actions require a key or value');
    return cloneElement(child, { value: child.props.value ?? String(child.key) });
  });
}

export function DropdownMenu<T>(
  props: Entries<T> & Actions & { 'aria-label': string; className?: string },
) {
  const { placement, onClose } = useContext(DropdownContext);
  return (
    <Menu.Portal container={document.fullscreenElement}>
      <Menu.Content
        className={`app-menu ${props.className ?? ''}`}
        aria-label={props['aria-label']}
        data-app-menu=""
        sideOffset={4}
        align={placement === 'bottom-start' ? 'start' : 'end'}
        collisionPadding={8}
        onCloseAutoFocus={(event) => {
          if (onClose) {
            event.preventDefault();
            onClose();
          } else if (
            document.activeElement !== document.body &&
            !document.activeElement?.closest('[role=menu]')
          ) {
            event.preventDefault();
          }
        }}
      >
        <MenuContext.Provider value={props}>{entries(props)}</MenuContext.Provider>
      </Menu.Content>
    </Menu.Portal>
  );
}

export function DropdownSection<T>(props: Entries<T> & { title?: string; showDivider?: boolean }) {
  return (
    <>
      <Menu.Group>
        {props.title && <Menu.Label className="app-menu__label">{props.title}</Menu.Label>}
        {entries(props)}
      </Menu.Group>
      {props.showDivider && <Menu.Separator className="app-menu__separator" />}
    </>
  );
}

export function DropdownItem({
  children,
  value,
  isDisabled,
  closeOnSelect,
  onPress,
  description,
  color,
  startContent,
  endContent,
  showDivider,
  ...rest
}: Item) {
  const menu = useContext(MenuContext);
  if (value === undefined) throw new Error('Menu items must be rendered inside a menu or section');
  const selected = menu.selectedKeys?.has(value);
  return (
    <>
      <Menu.Item
        {...rest}
        data-color={color}
        data-selected={selected}
        disabled={isDisabled || menu.disabledKeys?.includes(value)}
        onSelect={(event) => {
          if ((closeOnSelect ?? menu.closeOnSelect) === false) event.preventDefault();
          if (onPress) onPress();
          else menu.onAction?.(value);
        }}
      >
        {startContent}
        <span className="app-menu__text">
          {children}
          {description && <small>{description}</small>}
        </span>
        {endContent && <span aria-hidden>{endContent}</span>}
        {selected && <Check size={14} aria-hidden />}
      </Menu.Item>
      {showDivider && <Menu.Separator className="app-menu__separator" />}
    </>
  );
}
