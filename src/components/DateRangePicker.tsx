import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../utils/cx';
import { chartDate } from '../utils/dateUtils';
import {
    periodStart,
    periodEnd,
    presets,
    resolveRange,
    type Preset,
    type DateRange,
    type DateSelection,
    type RangeUnit,
} from '../utils/dateRange';
import styles from './DateRangePicker.module.css';
import type { TimeRange } from '../types';

interface Props {
    selection: DateSelection;
    bounds: DateRange;
    unit?: RangeUnit;
    onSelect: (preset: Exclude<TimeRange, 'Custom'>) => void;
    onApply: (range: DateRange) => void;
    previewPreset?: (preset: Preset) => DateRange;
}

function iso(date: Date) {
    return date.toISOString().slice(0, 10);
}
function shift(date: string, months: number) {
    return iso(
        new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 + months, 1))
    );
}

export default function DateRangePicker({
    selection,
    bounds,
    unit = 'Day',
    onSelect,
    onApply,
    previewPreset,
}: Props) {
    const [draft, setDraft] = useState<DateRange | null>(null);
    const [position, setPosition] = useState<DOMRect>();
    const [page, setPage] = useState(selection.from);
    const [choosingEnd, setChoosingEnd] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDivElement>(null);
    const min = periodStart(bounds.from, unit);
    const max = periodEnd(bounds.to, unit);
    function pageStart(date: string) {
        if (unit === 'Day') return date.slice(0, 7) + '-01';
        const year = Number(date.slice(0, 4));
        return String(unit === 'Year' ? year - (year % 12) : year).padStart(4, '0') + '-01-01';
    }
    const calendarStep = unit === 'Day' ? 1 : unit === 'Year' ? 144 : 12;
    function close() {
        setDraft(null);
        trigger.current?.focus();
    }
    const open = Boolean(draft);
    useEffect(() => {
        if (!open) return;
        function escape(event: KeyboardEvent) {
            if (event.key === 'Tab' && dialog.current) {
                const items = Array.from(
                    dialog.current.querySelectorAll<HTMLElement>(
                        'button:not(:disabled), input:not(:disabled)'
                    )
                ).filter(element => element.getClientRects().length > 0);
                const first = items[0],
                    last = items.at(-1);
                if (
                    event.shiftKey &&
                    (document.activeElement === first || document.activeElement === dialog.current)
                ) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                setDraft(null);
                trigger.current?.focus();
            }
        }
        document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [open]);
    useEffect(() => {
        if (open) dialog.current?.focus();
    }, [open]);
    const isDate = (date: string) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date;
    const valid =
        draft &&
        isDate(draft.from) &&
        isDate(draft.to) &&
        draft.from <= draft.to &&
        draft.from >= min &&
        draft.to <= max &&
        periodStart(draft.from, unit) >= min &&
        periodEnd(draft.to, unit) <= max;
    function fieldValue(date: string) {
        if (!isDate(date)) return date;
        if (unit === 'Month') return date.slice(0, 7);
        if (unit === 'Quarter')
            return date.slice(0, 4) + '-Q' + Math.ceil(Number(date.slice(5, 7)) / 3);
        if (unit === 'Year') return date.slice(0, 4);
        return date;
    }
    function changeField(field: keyof DateRange, value: string) {
        if (!draft) return;
        let date = value;
        if (unit === 'Month' && /^\d{4}-\d{2}$/.test(value)) date += '-01';
        if (unit === 'Year' && /^\d{4}$/.test(value)) date += '-01-01';
        if (unit === 'Quarter' && /^\d{4}-Q[1-4]$/.test(value))
            date =
                value.slice(0, 4) +
                '-' +
                String((Number(value.at(-1)) - 1) * 3 + 1).padStart(2, '0') +
                '-01';
        if (isDate(date)) date = field === 'from' ? periodStart(date, unit) : periodEnd(date, unit);
        setDraft({ ...draft, [field]: date });
        if (isDate(date)) setPage(date);
    }
    function choose(date: string) {
        if (!draft) return;
        if (!choosingEnd || date < draft.from) {
            setDraft({ from: date, to: periodEnd(date, unit) });
            setChoosingEnd(true);
        } else {
            setDraft({ ...draft, to: periodEnd(date, unit) });
            setChoosingEnd(false);
        }
    }
    function grid(month: string, second = false) {
        const year = Number(month.slice(0, 4));
        const monthNumber = Number(month.slice(5, 7));
        const first = new Date(Date.UTC(year, monthNumber - 1, 1));
        const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
        const count = unit === 'Day' ? days : unit === 'Month' ? 12 : unit === 'Quarter' ? 4 : 12;
        const entries = Array.from({ length: count }, (_, i) => {
            const date =
                unit === 'Day'
                    ? new Date(Date.UTC(year, monthNumber - 1, i + 1))
                    : unit === 'Year'
                      ? new Date(Date.UTC(year - (year % 12) + i, 0, 1))
                      : new Date(Date.UTC(year, i * (unit === 'Quarter' ? 3 : 1), 1));
            const key = iso(date);
            const label =
                unit === 'Day'
                    ? String(i + 1)
                    : unit === 'Quarter'
                      ? `Q${i + 1}`
                      : unit === 'Year'
                        ? String(date.getUTCFullYear())
                        : new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(
                              date
                          );
            const end = periodEnd(key, unit);
            const endpoint = key === draft?.from || end === draft?.to;
            return (
                <button
                    type="button"
                    key={key}
                    disabled={key < min || end > max}
                    aria-label={
                        unit === 'Day'
                            ? chartDate.format(date)
                            : unit === 'Year'
                              ? label
                              : `${label} ${year}`
                    }
                    aria-pressed={endpoint}
                    data-in-range={!!draft && key >= draft.from && end <= draft.to}
                    onClick={() => choose(key)}
                >
                    {label}
                </button>
            );
        });
        return (
            <section className={second ? styles.second : undefined}>
                <h4>
                    {unit === 'Day'
                        ? new Intl.DateTimeFormat('en', {
                              month: 'long',
                              year: 'numeric',
                              timeZone: 'UTC',
                          }).format(first)
                        : unit === 'Year'
                          ? `${year - (year % 12)} – ${year - (year % 12) + 11}`
                          : year}
                </h4>
                <div className={unit === 'Day' ? styles.days : styles.periods}>
                    {unit === 'Day' && (
                        <>
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                                <small key={day}>{day}</small>
                            ))}
                            {Array.from({ length: first.getUTCDay() }, (_, i) => (
                                <span key={i} />
                            ))}
                        </>
                    )}
                    {entries}
                </div>
            </section>
        );
    }

    function rangeTooltip(preset: TimeRange) {
        if (unit === 'Year' && preset === '6M') return 'Unavailable for annual periods';
        if (preset === 'Custom' && selection.preset !== 'Custom') return 'Choose a custom range';
        const range =
            preset === selection.preset || preset === 'Custom'
                ? selection
                : (previewPreset?.(preset) ?? resolveRange(preset, bounds, unit));
        return (
            chartDate.format(new Date(range.from)) + ' – ' + chartDate.format(new Date(range.to))
        );
    }

    return (
        <div className={styles.picker}>
            <div
                className="time-range-tabs"
                role="group"
                aria-label="Time range"
                data-testid="time-range-tabs"
            >
                {presets.map(preset => (
                    <button
                        key={preset}
                        type="button"
                        className={cx('time-tab', selection.preset === preset && 'active')}
                        aria-label={preset}
                        aria-pressed={selection.preset === preset}
                        data-testid={`time-range-${preset}`}
                        disabled={unit === 'Year' && preset === '6M'}
                        data-range-tooltip={rangeTooltip(preset)}
                        aria-description={rangeTooltip(preset)}
                        onClick={() => onSelect(preset)}
                    >
                        {preset}
                    </button>
                ))}
                <button
                    type="button"
                    ref={trigger}
                    className={cx('time-tab', selection.preset === 'Custom' && 'active')}
                    aria-label="Custom"
                    aria-pressed={selection.preset === 'Custom'}
                    aria-expanded={open}
                    aria-haspopup="dialog"
                    data-testid="time-range-Custom"
                    data-range-tooltip={rangeTooltip('Custom')}
                    aria-description={rangeTooltip('Custom')}
                    onClick={event => {
                        setPosition(event.currentTarget.getBoundingClientRect());
                        setDraft({
                            from: selection.from,
                            to: selection.to,
                        });
                        setPage(selection.from < min ? min : selection.from);
                        setChoosingEnd(false);
                    }}
                >
                    <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path d="M3 10h18M8 3v4M16 3v4" />
                    </svg>{' '}
                    Custom
                </button>
            </div>
            {draft &&
                createPortal(
                    <div
                        className={styles.overlay}
                        onPointerDown={event => {
                            if (event.target === event.currentTarget) close();
                        }}
                    >
                        <div
                            role="dialog"
                            aria-modal="true"
                            aria-label="Custom date range"
                            className={styles.dialog}
                            tabIndex={-1}
                            ref={dialog}
                            style={
                                {
                                    '--anchor-top': `${Math.min((position?.bottom ?? 0) + 10, window.innerHeight - 470)}px`,
                                    '--anchor-right': `${Math.max(12, Math.min(window.innerWidth - Math.min(580, window.innerWidth - 24) - 12, window.innerWidth - (position?.right ?? window.innerWidth)))}px`,
                                } as React.CSSProperties
                            }
                        >
                            <div className={styles.fields}>
                                {(['from', 'to'] as const).map(field => (
                                    <label key={field}>
                                        {field === 'from' ? 'From' : 'To'}
                                        <input
                                            type="text"
                                            autoComplete="off"
                                            spellCheck={false}
                                            placeholder={
                                                unit === 'Day'
                                                    ? 'YYYY-MM-DD'
                                                    : unit === 'Month'
                                                      ? 'YYYY-MM'
                                                      : unit === 'Quarter'
                                                        ? 'YYYY-Q1'
                                                        : 'YYYY'
                                            }
                                            id={field === 'from' ? 'start-date' : 'end-date'}
                                            value={fieldValue(draft[field])}
                                            onFocus={() => {
                                                if (isDate(draft[field])) setPage(draft[field]);
                                            }}
                                            onChange={event =>
                                                changeField(field, event.target.value)
                                            }
                                        />{' '}
                                    </label>
                                ))}
                            </div>
                            <div className={styles.calendarFrame}>
                                <div className={styles.navigation}>
                                    <button
                                        type="button"
                                        aria-label="Previous calendar page"
                                        disabled={pageStart(page) <= pageStart(min)}
                                        onClick={() =>
                                            setPage(shift(pageStart(page), -calendarStep))
                                        }
                                    >
                                        ‹
                                    </button>
                                    <button
                                        type="button"
                                        aria-label="Next calendar page"
                                        disabled={shift(pageStart(page), calendarStep) > max}
                                        onClick={() =>
                                            setPage(shift(pageStart(page), calendarStep))
                                        }
                                    >
                                        ›
                                    </button>
                                </div>
                                <div className={styles.calendars}>
                                    {grid(page)}
                                    {unit === 'Day' && grid(shift(page, 1), true)}
                                </div>
                            </div>
                            {!valid && (
                                <p role="status">
                                    Choose both dates in order, within the available history.
                                </p>
                            )}
                            <div className={styles.actions}>
                                <button type="button" className="btn-secondary" onClick={close}>
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="btn-primary"
                                    disabled={!valid}
                                    onClick={() => {
                                        onApply({
                                            from: periodStart(draft.from, unit),
                                            to: periodEnd(draft.to, unit),
                                        });
                                        close();
                                    }}
                                >
                                    Apply range
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
