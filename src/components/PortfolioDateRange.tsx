import DateRangePicker from './DateRangePicker';
import type { Asset, TimeRange } from '../types';
import { calendarBounds, portfolioRange, type DateRange } from '../utils/dateRange';
import { useReportingDate } from '../hooks/useReportingDate';

export default function PortfolioDateRange({
    assets,
    calendarAssets = assets,
    timeRange,
    customStartDate,
    customEndDate,
    setTimeRange,
    setCustomStartDate,
    setCustomEndDate,
}: {
    assets: Asset[];
    calendarAssets?: Asset[];
    timeRange: TimeRange;
    customStartDate: string;
    customEndDate: string;
    setTimeRange: (range: TimeRange) => void;
    setCustomStartDate: (date: string) => void;
    setCustomEndDate: (date: string) => void;
}) {
    const today = useReportingDate();
    const selection = portfolioRange(assets, timeRange, customStartDate, customEndDate, today);
    const bounds = calendarBounds(calendarAssets, today, selection);
    function apply(range: DateRange) {
        setCustomStartDate(range.from);
        setCustomEndDate(range.to);
        setTimeRange('Custom');
    }
    return (
        <DateRangePicker
            selection={{ ...selection, preset: timeRange }}
            bounds={bounds}
            previewPreset={preset => portfolioRange(assets, preset, undefined, undefined, today)}
            onSelect={setTimeRange}
            onApply={apply}
        />
    );
}
