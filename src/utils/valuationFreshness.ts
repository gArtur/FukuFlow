import type { ValuationFrequency } from '../types';
import { shiftPeriod } from './dateRange';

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
