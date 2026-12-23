import { forwardRef, type ComponentProps } from 'react';
import Icon from './Icon';
import Tooltip from './Tooltip';
import { Button } from './ui';

type Props = ComponentProps<typeof Button> & {
  label: string;
  icon: ComponentProps<typeof Icon>['name'];
};

export default forwardRef<HTMLButtonElement, Props>(function IconAction(
  { label, icon, ...props },
  ref,
) {
  return (
    <Tooltip content={label}>
      <Button ref={ref} size="sm" variant="bordered" isIconOnly aria-label={label} {...props}>
        <Icon name={icon} width={15} />
      </Button>
    </Tooltip>
  );
});
