import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import RiskCoverage from '../../components/RiskCoverage';
import { calculatePerformance } from '../../utils/performance';
import { calculateMonthlyRisk } from '../../utils/performanceRisk';
import type { Asset } from '../../types';

it('explains separated monthly results after a complete loss even when no month is missing', () => {
    const asset: Asset = {
        id: 'fund',
        name: 'Fund',
        ownerId: 'owner',
        category: 'etf',
        currentValue: 121,
        purchaseAmount: 200,
        purchaseDate: '2024-01-31',
        valueHistory: [
            { date: '2024-01-31', value: 100, openingCapital: 100, flowKind: 'opening' },
            { date: '2024-02-29', value: 0, flowKind: 'external' },
            { date: '2024-03-15', value: 100, investmentChange: 100, flowKind: 'external' },
            { date: '2024-03-31', value: 110, flowKind: 'external' },
            { date: '2024-04-30', value: 121, flowKind: 'external' },
        ],
    };
    const performance = calculatePerformance(
        [asset],
        new Date('2024-02-01'),
        new Date('2024-04-30')
    );
    const risk = calculateMonthlyRisk([asset], performance);
    render(<RiskCoverage risk={risk} />);
    expect(screen.getByTestId('risk-coverage')).toHaveTextContent('3 of 3 full months');
    expect(screen.getByTestId('risk-coverage')).toHaveTextContent('complete investment loss');
});
