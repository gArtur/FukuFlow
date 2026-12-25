import DateRangePicker from './DateRangePicker';
import type { Asset, TimeRange } from '../types';
import { historyStart, resolveRange, type DateRange } from '../utils/dateRange';
import { reportDate } from '../utils/dateUtils';

export default function PortfolioDateRange({
    assets,
    timeRange,
    customStartDate,
    customEndDate,
    setTimeRange,
    setCustomStartDate,
    setCustomEndDate,
}: {
    assets: Asset[];
    timeRange: TimeRange;
    customStartDate: string;
    customEndDate: string;
    setTimeRange: (range: TimeRange) => void;
    setCustomStartDate: (date: string) => void;
    setCustomEndDate: (date: string) => void;
}) {
    const bounds = { from: historyStart(assets), to: reportDate() };
    const selection =
        timeRange === 'Custom' && customStartDate && customEndDate
            ? { from: customStartDate, to: customEndDate }
            : resolveRange(timeRange === 'Custom' ? 'MAX' : timeRange, bounds, 'Day');
    function apply(range: DateRange) {
        setCustomStartDate(range.from);
        setCustomEndDate(range.to);
        setTimeRange('Custom');
    }
    return (
        <DateRangePicker
            selection={{ ...selection, preset: timeRange }}
            bounds={bounds}
            onSelect={setTimeRange}
            onApply={apply}
        />
    );
}
