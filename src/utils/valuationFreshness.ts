import type { ValuationFrequency } from '../types';
import { shiftPeriod } from './dateRange';
import { calendarMonthAnniversary, isDateOnly } from './dateUtils';

const intervalMonths: Record<ValuationFrequency, number> = {
    monthly: 1,
    quarterly: 3,
    semiannual: 6,
    annual: 12,
};

export function isValuationCurrent(
    valuationDate: string,
    measurementMonth: string,
    frequency: ValuationFrequency = 'monthly'
) {
    return (
        valuationDate.slice(0, 7) >= shiftPeriod(measurementMonth, 1 - intervalMonths[frequency])
    );
}

/** Rolling validity for a daily measurement boundary. Calendar report coverage is separate. */
export function valuationValidThrough(
    valuationDate: string,
    frequency: ValuationFrequency = 'monthly'
): string | undefined {
    if (!isDateOnly(valuationDate)) return undefined;
    return calendarMonthAnniversary(valuationDate, intervalMonths[frequency]);
}
