import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle, X } from 'lucide-react';
import { forwardRef, useId, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'ui-button inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-(--radius) border border-transparent',
  {
    variants: {
      variant: {
        solid: 'ui-button--solid',
        bordered: 'ui-button--bordered',
        light: 'ui-button--light',
        flat: 'ui-button--flat',
      },
      color: {
        primary: 'ui-button--primary',
        danger: 'ui-button--danger',
      },
      size: {
        sm: 'h-(--compact-control-height) px-2',
        md: 'h-(--control-height) px-3',
      },
      isIconOnly: { true: 'aspect-square px-0' },
    },
    defaultVariants: { variant: 'solid', size: 'md' },
  },
);

type ButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'color'> &
  VariantProps<typeof buttonVariants> & {
    isDisabled?: boolean;
    isLoading?: boolean;
    onPress?(): void;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    color,
    size,
    isIconOnly,
    isLoading,
    isDisabled,
    disabled,
    type = 'button',
    onClick,
    onPress,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, color, size, isIconOnly }), className)}
      disabled={disabled || isDisabled || isLoading}
      aria-busy={isLoading || undefined}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onPress?.();
      }}
      {...props}
    >
      {isLoading && (
        <LoaderCircle size={14} aria-hidden="true" className="motion-safe:animate-spin" />
      )}
      {(!isLoading || !isIconOnly) && children}
    </button>
  );
});

type InputProps = Omit<ComponentPropsWithoutRef<'input'>, 'size'> & {
  label?: ReactNode;
  labelPlacement?: 'outside';
  size?: 'sm';
  isRequired?: boolean;
  isDisabled?: boolean;
  errorMessage?: string;
  startContent?: ReactNode;
  endContent?: ReactNode;
  isClearable?: boolean;
  onClear?(): void;
  onValueChange?(value: string): void;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    labelPlacement,
    size,
    isRequired,
    isDisabled,
    errorMessage,
    startContent,
    endContent,
    isClearable,
    onClear,
    onChange,
    onValueChange,
    onInvalid,
    className,
    id,
    required = isRequired,
    disabled = isDisabled,
    'aria-describedby': describedBy,
    ...props
  },
  ref,
) {
  const { t } = useTranslation('settings');
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [invalid, setInvalid] = useState(false);
  const errorId = invalid && errorMessage ? inputId + '-error' : undefined;
  return (
    <div className={cn('ui-field flex min-w-0 flex-col gap-1', className)} data-slot="base">
      {label && (
        <label htmlFor={inputId} className="ui-field__label" data-placement={labelPlacement}>
          {label}
          {required && (
            <span aria-hidden="true" className="ui-field__required">
              {' '}
              *
            </span>
          )}
        </label>
      )}
      <div
        className="ui-field__control flex min-w-0 items-center gap-1.5 px-2"
        data-slot="input-wrapper"
        data-size={size}
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
      >
        {startContent}
        <input
          {...props}
          ref={ref}
          data-slot="input"
          id={inputId}
          className="h-full w-full min-w-0 flex-1 bg-transparent"
          disabled={disabled}
          required={required}
          aria-invalid={invalid || props['aria-invalid']}
          aria-describedby={[describedBy, errorId].filter(Boolean).join(' ') || undefined}
          onInvalid={(event) => {
            setInvalid(true);
            onInvalid?.(event);
          }}
          onChange={(event) => {
            if (invalid) setInvalid(!event.currentTarget.validity.valid);
            onChange?.(event);
            onValueChange?.(event.currentTarget.value);
          }}
        />
        {isClearable && props.value && !disabled && !props.readOnly ? (
          <button
            type="button"
            className="ui-field__clear inline-flex items-center justify-center"
            aria-label={t('clear')}
            onClick={(event) => {
              event.currentTarget.parentElement?.querySelector('input')?.focus();
              onClear?.();
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
        {endContent}
      </div>
      {errorId && (
        <span className="ui-field__error" id={errorId} role="alert">
          {errorMessage}
        </span>
      )}
    </div>
  );
});

type SwitchProps = ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> & {
  size?: 'sm';
  isSelected: boolean;
  isDisabled?: boolean;
  onValueChange(value: boolean): void;
};

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  { className, size, isSelected, isDisabled, onValueChange, children, ...props },
  ref,
) {
  return (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn('ui-switch inline-flex items-center gap-2', className)}
      data-slot="switch"
      data-size={size}
      checked={isSelected}
      onCheckedChange={onValueChange}
      disabled={isDisabled}
      {...props}
    >
      <span className="ui-switch__track">
        <SwitchPrimitive.Thumb className="ui-switch__thumb" />
      </span>
      {children}
    </SwitchPrimitive.Root>
  );
});

export function Progress({
  size,
  value,
  isIndeterminate,
  className,
  ...props
}: ComponentPropsWithoutRef<'progress'> & { size?: 'sm'; isIndeterminate?: boolean }) {
  return (
    <progress
      className={cn('ui-progress w-full', className)}
      data-size={size}
      max={100}
      value={isIndeterminate ? undefined : value}
      {...props}
    />
  );
}
