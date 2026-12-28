import type { InitialValuationInput } from '../types';
import { parseValue } from './index';

export interface InitialValuationDraft {
    value: string;
    invested: string;
    date: string;
    flowKind: InitialValuationInput['flowKind'];
}

export function newInitialValuation(): InitialValuationDraft {
    return {
        value: '',
        invested: '',
        date: new Date().toISOString().slice(0, 10),
        flowKind: 'opening',
    };
}

export function evaluateInitialValuation({
    value,
    invested,
    flowKind,
    date,
}: InitialValuationDraft) {
    const currentValue = parseValue(value);
    const hasValidValue = /\d/.test(value) && Number.isFinite(currentValue);
    const investedCapital = invested.trim()
        ? parseValue(invested)
        : flowKind === 'external'
          ? currentValue
          : null;
    const hasValidInvestment =
        (!invested.trim() || (/\d/.test(invested) && Number.isFinite(parseValue(invested)))) &&
        (flowKind === 'opening' || (investedCapital ?? 0) > 0);
    const valid =
        hasValidValue && hasValidInvestment && Boolean(date) && Number.isFinite(Date.parse(date));
    const snapshot: InitialValuationInput | undefined = valid
        ? {
              value: currentValue,
              date: new Date(date).toISOString(),
              investmentChange: flowKind === 'external' ? (investedCapital ?? 0) : 0,
              flowKind,
              ...(flowKind === 'opening' ? { openingCapital: investedCapital } : {}),
              notes: '',
          }
        : undefined;
    return { currentValue, hasValidValue, investedCapital, hasValidInvestment, snapshot };
}
