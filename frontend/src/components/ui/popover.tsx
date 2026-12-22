import * as Primitive from '@radix-ui/react-popover';
import {
  createContext,
  useContext,
  type HTMLAttributes,
  type ReactElement,
  type RefObject,
} from 'react';

type Position = {
  placement?: 'bottom-start' | 'bottom-end' | 'top-end';
  portalContainer?: HTMLElement;
};

const PositionContext = createContext<Position>({});

export function Popover({
  children,
  isOpen,
  onOpenChange,
  portalContainer,
  placement,
  triggerRef,
}: Position & {
  children: [ReactElement, ReactElement];
  isOpen?: boolean;
  onOpenChange?(open: boolean): void;
  triggerRef?: RefObject<HTMLElement>;
}) {
  return (
    <PositionContext.Provider value={{ placement, portalContainer }}>
      <Primitive.Root open={isOpen} onOpenChange={onOpenChange}>
        {triggerRef ? <Primitive.Anchor asChild>{children[0]}</Primitive.Anchor> : children[0]}
        {children[1]}
      </Primitive.Root>
    </PositionContext.Provider>
  );
}

export function PopoverTrigger({ children }: { children: ReactElement }) {
  return <Primitive.Trigger asChild>{children}</Primitive.Trigger>;
}

export function PopoverContent({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  const { placement, portalContainer } = useContext(PositionContext);
  return (
    <Primitive.Portal container={portalContainer}>
      <Primitive.Content
        {...props}
        className={`app-popover ${className}`}
        side={placement === 'top-end' ? 'top' : 'bottom'}
        align={placement === 'bottom-start' ? 'start' : 'end'}
        sideOffset={5}
        collisionPadding={8}
      />
    </Primitive.Portal>
  );
}
