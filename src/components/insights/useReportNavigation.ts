import { useMemo, useState } from 'react';
import type { Asset } from '../../types';
import {
    historyStart,
    normalizeRange,
    periodEnd,
    periodStart,
    resolveRange,
    type DateRange,
    type Preset,
} from '../../utils/dateRange';
import {
    createReportLookup,
    currentPeriod,
    monthsPerUnit,
    reportDate,
    shiftPeriod,
    type Unit,
} from '../../utils/insights';
import { defaults, loadPreferences, type Preferences } from './preferences';

function includesPeriod(range: DateRange, period: string) {
    const date = period + '-01';
    return date >= range.from && date <= range.to;
}

export function useReportNavigation(assets: Asset[], owner: string) {
    const [preferences, setPreferences] = useState(loadPreferences);
    const [anchor, setAnchor] = useState<string | null>(null);
    const { unit, range, customRange, offset } = preferences;
    const current = currentPeriod(unit);
    const today = reportDate();

    const periods = useMemo(() => {
        // Keep enough periods for navigation even before the first Snapshot.
        const earliest = shiftPeriod(
            current,
            -Math.max(60 / monthsPerUnit[unit], Math.min(offset, 120)),
            unit
        );
        const history = shiftPeriod(historyStart(assets).slice(0, 7), 0, unit);
        const first = history < earliest ? history : earliest;
        const list = [];
        for (let p = current; p >= first; p = shiftPeriod(p, -1, unit)) list.push(p);
        return list;
    }, [assets, current, unit, offset]);

    const fullBounds = {
        from: periods.at(-1)! + '-01',
        to: periodEnd(current + '-01', unit),
    };
    const custom =
        range === 'Custom' && customRange
            ? normalizeRange(customRange, fullBounds, unit)
            : undefined;
    const reportingPeriods = custom ? periods.filter(p => includesPeriod(custom, p)) : periods;
    const preferredPeriod = periods[offset] ?? periods[1] ?? current;
    const period = reportingPeriods.includes(preferredPeriod)
        ? preferredPeriod
        : reportingPeriods[0];

    const scopedAssets = useMemo(
        () => assets.filter(asset => owner === 'all' || asset.ownerId === owner),
        [assets, owner]
    );
    const historyFrom = periodStart(historyStart(scopedAssets), unit);
    const maxBounds = {
        from: historyFrom < period + '-01' ? historyFrom : period + '-01',
        to: fullBounds.to,
    };
    const bounds = range === 'MAX' ? maxBounds : fullBounds;
    const preset = range === 'Custom' ? 'MAX' : range;
    const storedAnchor = anchor && periods.includes(anchor) ? anchor : period;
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

    function keepWindowFor(value: string) {
        // Keep the visible window when selecting one of its reports.
        if (range !== 'Custom') setAnchor(includesPeriod(selection, value) ? visibleAnchor : value);
    }

    function selectPeriod(value: string) {
        if (!reportingPeriods.includes(value)) return;
        keepWindowFor(value);
        update({ offset: periods.indexOf(value) });
    }

    function selectUnit(value: Unit) {
        if (value === unit) return;
        setAnchor(null);
        update({
            unit: value,
            offset: 1,
            pinned: null,
            customRange:
                customRange &&
                normalizeRange(customRange, { from: fullBounds.from, to: today }, value),
            range: value === 'Year' && range === '6M' ? '1Y' : range,
        });
    }

    function selectPreset(value: Preset) {
        setAnchor(period);
        update({ range: value, customRange: undefined, offset: periods.indexOf(period) });
    }

    function applyCustomRange(value: DateRange) {
        const customRange = normalizeRange(value, fullBounds, unit);
        const selected = includesPeriod(customRange, period)
            ? period
            : (periods.find(p => includesPeriod(customRange, p)) ?? period);
        update({ range: 'Custom', customRange, offset: periods.indexOf(selected) });
    }

    function replacePreferences(value: Preferences) {
        if (
            value === defaults ||
            value.unit !== unit ||
            value.range !== range ||
            value.customRange !== customRange
        ) {
            setAnchor(null);
        } else if (value.offset !== offset) {
            keepWindowFor(periods[value.offset] ?? periods[1] ?? current);
        }
        setPreferences(value);
    }

    const periodIndex = reportingPeriods.indexOf(period);
    return {
        preferences,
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
                bounds,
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
