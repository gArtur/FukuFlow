import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { useReportingDate } from '../../hooks/useReportingDate';
import type { Asset } from '../../types';
import {
    historyStart,
    currentPeriod,
    monthsPerUnit,
    shiftPeriod,
    type Unit,
    normalizeRange,
    periodEnd,
    periodStart,
    resolveRange,
    type DateRange,
    type Preset,
} from '../../utils/dateRange';
import { createReportLookup } from '../../utils/insights';
import { defaults, loadPreferences, type Preferences } from './preferences';

function includesPeriod(range: DateRange, period: string) {
    const date = period + '-01';
    return date >= range.from && date <= range.to;
}

export type ReportPreferencesState = [Preferences, Dispatch<SetStateAction<Preferences>>];

export function useReportNavigation(
    assets: Asset[],
    scopedAssets: Asset[],
    singleAsset: boolean,
    preferencesState?: ReportPreferencesState
) {
    const localPreferences = useState(loadPreferences);
    const [preferences, setPreferences] = preferencesState ?? localPreferences;
    const { unit, range, customRange, offset } = preferences;
    const today = useReportingDate();
    const current = currentPeriod(unit, today);

    const periods = useMemo(() => {
        // Keep enough periods for navigation even before the first Snapshot.
        const [year, month] = current.split('-').map(Number);
        const maximumOffset = Math.floor((year * 12 + month - 1) / monthsPerUnit[unit]);
        const validOffset = (value: number) => (value <= maximumOffset ? value : 1);
        const earliest = shiftPeriod(
            current,
            -Math.max(
                60 / monthsPerUnit[unit],
                validOffset(offset),
                validOffset(preferences.anchorOffset ?? 0)
            ),
            unit
        );
        const history = shiftPeriod(historyStart(assets, today).slice(0, 7), 0, unit);
        const first = [
            earliest,
            history,
            customRange ? shiftPeriod(customRange.from.slice(0, 7), 0, unit) : current,
        ].sort()[0];
        const list = [];
        for (let p = current; p >= first; p = shiftPeriod(p, -1, unit)) {
            list.push(p);
            if (p === first) break;
        }
        return list;
    }, [assets, current, unit, offset, customRange, preferences.anchorOffset, today]);

    const fullBounds = {
        from: periods.at(-1)! + '-01',
        to: periodEnd(current + '-01', unit),
    };
    const custom =
        range === 'Custom' && customRange
            ? normalizeRange(customRange, fullBounds, unit)
            : undefined;
    const historyFrom = periodStart(historyStart(scopedAssets, today), unit);
    const preferredPeriod =
        custom && preferences.customPeriod
            ? preferences.customPeriod
            : (periods[offset] ?? periods[1] ?? current);
    const maxBounds = {
        from:
            singleAsset && preferredPeriod + '-01' < historyFrom
                ? preferredPeriod + '-01'
                : historyFrom,
        to: fullBounds.to,
    };
    const fixedRange = custom ?? (range === 'MAX' ? maxBounds : undefined);
    const reportingPeriods = fixedRange
        ? periods.filter(p => includesPeriod(fixedRange, p))
        : periods;
    const period = reportingPeriods.includes(preferredPeriod)
        ? preferredPeriod
        : reportingPeriods[0];

    const bounds = range === 'MAX' ? maxBounds : fullBounds;
    const preset = range === 'Custom' ? 'MAX' : range;
    const storedAnchor = periods[preferences.anchorOffset ?? offset] ?? period;
    const anchored = resolveRange(preset, bounds, unit, storedAnchor + '-01');
    const visibleAnchor = includesPeriod(anchored, period) ? storedAnchor : period;
    const selection =
        custom ??
        (visibleAnchor === storedAnchor
            ? anchored
            : resolveRange(preset, bounds, unit, visibleAnchor + '-01'));

    const reportFor = useMemo(
        () => createReportLookup(scopedAssets, unit, today),
        [scopedAssets, unit, today]
    );
    const report = reportFor(period);
    const reports = useMemo(
        () =>
            periods
                .filter(key => includesPeriod({ from: selection.from, to: selection.to }, key))
                .map(reportFor)
                .reverse(),
        [periods, reportFor, selection.from, selection.to]
    );

    function update(changes: Partial<Preferences>) {
        setPreferences(previous => ({ ...previous, ...changes }));
    }

    function anchorFor(value: string) {
        // Keep the visible window when selecting one of its reports.
        return periods.indexOf(includesPeriod(selection, value) ? visibleAnchor : value);
    }

    function selectPeriod(value: string) {
        if (!reportingPeriods.includes(value)) return;
        update({
            offset: periods.indexOf(value),
            ...(preferences.pinned === value ? { pinned: null } : {}),
            ...(range === 'Custom' ? { customPeriod: value } : { anchorOffset: anchorFor(value) }),
        });
    }

    function selectUnit(value: Unit) {
        if (value === unit) return;
        const normalized =
            custom && normalizeRange(custom, { from: fullBounds.from, to: today }, value);
        update({
            unit: value,
            offset: period === current ? 0 : 1,
            pinned: null,
            anchorOffset: undefined,
            customRange: normalized,
            // Preserve a current selection across units. For completed periods, use the
            // last completed period or the latest valid choice within a Custom range.
            customPeriod: undefined,
            range: value === 'Year' && range === '6M' ? '1Y' : range,
        });
    }

    function selectPreset(value: Preset) {
        if (value === range) return;
        update({
            range: value,
            customRange: undefined,
            customPeriod: undefined,
            offset: periods.indexOf(period),
            anchorOffset: periods.indexOf(period),
        });
    }

    function applyCustomRange(value: DateRange) {
        const customRange = normalizeRange(value, fullBounds, unit);
        const selected = includesPeriod(customRange, period)
            ? period
            : (periods.find(p => includesPeriod(customRange, p)) ?? period);
        update({
            range: 'Custom',
            customRange,
            offset: periods.indexOf(selected),
            customPeriod: selected,
            anchorOffset: undefined,
        });
    }

    function replacePreferences(value: Preferences) {
        if (value === defaults) {
            setPreferences(defaults);
            return;
        }
        const selected = periods[value.offset];
        if (!selected || !reportingPeriods.includes(selected)) return;
        setPreferences({
            ...value,
            ...(range === 'Custom'
                ? { customPeriod: selected }
                : { anchorOffset: anchorFor(selected) }),
        });
    }

    const periodIndex = reportingPeriods.indexOf(period);
    const effectiveOffset = periods.indexOf(period);
    const effectiveAnchor = periods.indexOf(visibleAnchor);
    const effectiveCustomFrom = custom?.from;
    const effectiveCustomTo = custom?.to;
    // Keep Settings and the saved record synchronized with the rendered report.
    const effectivePreferences = useMemo(() => {
        if (
            range !== 'Custom' &&
            preferences.offset === effectiveOffset &&
            (preferences.anchorOffset ?? effectiveOffset) === effectiveAnchor
        )
            return preferences;
        return {
            ...preferences,
            offset: effectiveOffset,
            anchorOffset: range === 'Custom' ? undefined : effectiveAnchor,
            customRange:
                effectiveCustomFrom && effectiveCustomTo
                    ? { from: effectiveCustomFrom, to: effectiveCustomTo }
                    : undefined,
            customPeriod: range === 'Custom' ? period : undefined,
        };
    }, [
        preferences,
        effectiveOffset,
        effectiveAnchor,
        range,
        period,
        effectiveCustomFrom,
        effectiveCustomTo,
    ]);
    return {
        preferences: effectivePreferences,
        update: (
            changes: Partial<Omit<Preferences, 'unit' | 'offset' | 'range' | 'customRange'>>
        ) => update(changes),
        replacePreferences,
        periods,
        reportingPeriods,
        period,
        selectPeriod,
        selectUnit,
        previousPeriod: reportingPeriods.at(periodIndex + 1),
        nextPeriod: periodIndex > 0 ? reportingPeriods[periodIndex - 1] : undefined,
        report,
        reportFor,
        trends: {
            period,
            unit,
            reports,
            selectPeriod,
            rangePicker: {
                selection: { ...selection, preset: range },
                bounds: fullBounds,
                unit,
                previewPreset: (value: Preset) =>
                    resolveRange(
                        value,
                        value === 'MAX' ? maxBounds : fullBounds,
                        unit,
                        period + '-01'
                    ),
                onSelect: selectPreset,
                onApply: applyCustomRange,
            },
        },
    };
}

export type TrendsNavigation = ReturnType<typeof useReportNavigation>['trends'];
