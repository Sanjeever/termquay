import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-(--color-border) bg-(--color-surface) px-1.5 text-xs text-(--color-muted) select-none',
        className,
      )}
      {...props}
    />
  );
}
