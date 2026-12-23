import type { ReactNode } from 'react';

interface ChoiceProps<T extends string> {
    label: string;
    options: readonly T[];
    selected: T;
    onSelect: (value: T) => void;
    testId?: string;
    optionId?: (value: T) => string;
}

function Choices<T extends string>({
    label,
    options,
    selected,
    onSelect,
    testId,
    optionId,
    view,
}: ChoiceProps<T> & { view: boolean }) {
    return (
        <div
            role="group"
            aria-label={label}
            className={view ? 'view-toggle' : 'time-range-tabs'}
            data-testid={testId}
        >
            {options.map(value => (
                <button
                    type="button"
                    key={value}
                    data-testid={optionId?.(value)}
                    aria-pressed={selected === value}
                    className={
                        (view ? 'view-tab' : 'time-tab') + (selected === value ? ' active' : '')
                    }
                    onClick={() => onSelect(value)}
                >
                    {value}
                </button>
            ))}
        </div>
    );
}
export function ViewTabs<T extends string>(props: ChoiceProps<T>) {
    return <Choices {...props} view />;
}
export function SegmentedControl<T extends string>(props: ChoiceProps<T>) {
    return <Choices {...props} view={false} />;
}
interface BlockProps {
    children: ReactNode;
    className?: string;
    testId?: string;
}
export function ChartCard({
    children,
    className = '',
    testId,
    label,
}: BlockProps & { label?: string }) {
    const Element = label ? 'section' : 'div';
    return (
        <Element aria-label={label} className={'chart-card ' + className} data-testid={testId}>
            {children}
        </Element>
    );
}
export function MetricRow({ children, className = '', testId }: BlockProps) {
    return (
        <div className={'chart-metrics-row ' + className} data-testid={testId}>
            {children}
        </div>
    );
}
