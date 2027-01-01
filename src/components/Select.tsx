import type { ComponentProps } from 'react';
import { cx } from '../utils';
import './Select.css';

type SelectProps = ComponentProps<'select'> & { variant?: 'field' | 'compact' };

export default function Select({ className, variant = 'compact', ...props }: SelectProps) {
    return (
        <select
            {...props}
            className={cx('app-select', variant === 'field' && 'form-select', className)}
        />
    );
}
