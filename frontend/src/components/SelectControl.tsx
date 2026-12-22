import { t as translate } from '../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import {
  Children,
  isValidElement,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type SelectHTMLAttributes,
} from 'react';
import * as Select from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import Tooltip from './Tooltip';

export default function SelectControl({
  children,
  value,
  defaultValue,
  onChange,
  className,
  id,
  title,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'multiple' | 'size'>) {
  const { i18n } = useTranslation();
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<ComponentProps<'option'>>(child)) return [];
    const text = Children.toArray(child.props.children).join('');
    return [{ text, value: String(child.props.value ?? text), disabled: child.props.disabled }];
  });
  const [selected, setSelected] = useState(String(defaultValue ?? options[0]?.value ?? ''));
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const ariaLabel = props['aria-label'];
  const [label, setLabel] = useState(props['aria-label'] || title || translate('common:select'));
  const [invalid, setInvalid] = useState(false);
  useLayoutEffect(() => {
    if (ariaLabel || title) {
      setLabel(ariaLabel || title!);
      return;
    }
    const parent = native.current?.closest('label');
    const text = parent
      ? Array.from(parent.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join('')
          .trim()
      : id
        ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent
        : '';
    setLabel(text || translate('common:select'));
  }, [id, ariaLabel, title, i18n.resolvedLanguage]);
  const current = String(value ?? selected);
  const active = options.find((option) => option.value === current);
  return (
    <>
      <select
        {...props}
        ref={native}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        value={current}
        onInvalid={(event) => {
          event.preventDefault();
          setInvalid(true);
          const details = native.current?.closest('details');
          if (details) details.open = true;
          requestAnimationFrame(() => trigger.current?.focus());
        }}
        onChange={(event) => {
          setInvalid(false);
          setSelected(event.target.value);
          onChange?.(event);
        }}
      >
        {children}
      </select>
      <span className={`select-control ${className || ''}`}>
        <Select.Root
          disabled={props.disabled}
          value={`value:${current}`}
          onValueChange={(key) => {
            if (!native.current) return;
            // Radix reserves the empty string. Prefix all values, including user-defined tags.
            native.current.value = key.slice('value:'.length);
            native.current.dispatchEvent(new Event('change', { bubbles: true }));
          }}
        >
          <Tooltip content={title} isDisabled={props.disabled}>
            <Select.Trigger
              ref={trigger}
              id={id}
              className="select-trigger"
              role="button"
              aria-haspopup="listbox"
              aria-autocomplete={undefined}
              aria-label={[active?.text, label].filter(Boolean).join(' ')}
              aria-invalid={invalid || undefined}
            >
              <span className="select-value">{active?.text}</span>
              <Select.Icon asChild>
                <ChevronDown size={14} />
              </Select.Icon>
            </Select.Trigger>
          </Tooltip>
          <Select.Portal container={document.fullscreenElement}>
            <Select.Content
              className="select-popover"
              position="popper"
              sideOffset={4}
              collisionPadding={8}
              aria-label={label}
            >
              <Select.Viewport className="select-options">
                {options.map((option) => (
                  <Select.Item
                    key={option.value}
                    value={`value:${option.value}`}
                    disabled={option.disabled}
                    textValue={option.text}
                  >
                    <Select.ItemText>{option.text}</Select.ItemText>
                    <Select.ItemIndicator>
                      <Check size={14} aria-hidden />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
        {invalid && (
          <span className="error" role="alert">
            {translate('common:select2', { value1: label })}
          </span>
        )}
      </span>
    </>
  );
}
