import { render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import type { Asset } from '../../types';
import { buildReport, type Unit } from '../../utils/insights';
import KeyInsights from '../../components/insights/KeyInsights';

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD', formatAmount: String }),
}));

function fund(values: number[], flow = 0, name = 'Fund'): Asset {
    return {
        id: name,
        name,
        category: 'etf',
        ownerId: name,
        purchaseDate: '2024-12-31',
        purchaseAmount: values[0],
        currentValue: 0,
        valueHistory: values.map((value, i) => ({
            date: new Date(Date.UTC(2025, i, 0)).toISOString().slice(0, 10),
            flowKind: i ? 'external' : 'opening',
            openingCapital: i ? undefined : values[0],
            investmentChange: i ? flow : 0,
            value,
        })),
    };
}

function show(assets: Asset[], period = '2025-01', unit: Unit = 'Month', limit = 3) {
    render(
        <KeyInsights
            report={buildReport(assets, period, unit, '2026-02-01')}
            reportFor={key => buildReport(assets, key, unit, '2026-02-01')}
            limit={limit}
        />
    );
    return screen.getByRole('region', { name: 'Key Insights' });
}

it('explains growth and compares gains to additions without duplicating a single asset', () => {
    const notes = show([fund([100, 120], 5)]);
    expect(notes).toHaveTextContent('75% of growth');
    expect(notes).toHaveTextContent('exceeded net contributions by 10');
    expect(notes).not.toHaveTextContent('Fund');
});

it('provides concrete observations for an estimated period with current valuations', () => {
    const asset = fund([100, 120], 5);
    asset.valueHistory[1].date = '2025-01-15';
    const notes = show([asset]);
    expect(notes).toHaveTextContent('75% of growth');
    expect(notes).toHaveTextContent('exceeded net contributions by 10');
    expect(notes).not.toHaveTextContent('Review valuation dates');
});

it('qualifies observations when an asset is overdue', () => {
    const notes = show([fund([100, 120], 5), fund([100], 0, 'Stale')]);
    expect(notes).toHaveTextContent('75% of recorded growth');
    expect(notes).not.toHaveTextContent(/Highest|consecutive|First close/);
});

it('avoids record-return claims when movement classification is uncertain', () => {
    const asset = fund([100, 100, 100, 100, 120]);
    asset.valueHistory[4].flowKind = undefined;
    asset.valueHistory[4].investmentChange = 10;
    const notes = show([asset], '2025-04');
    expect(notes).toHaveTextContent('50% of recorded growth');
    expect(notes).not.toHaveTextContent('Highest monthly return');
});

it('prioritizes missing valuations over trend claims', () => {
    const notes = show([fund([100, 110, 120, 130])], '2025-04');
    expect(notes).toHaveTextContent('Snapshot');
    expect(notes).not.toHaveTextContent(/record|streak|growth/);
});

it('identifies the largest positive contributor and concentration across scoped assets', () => {
    const notes = show([fund([100, 130], -5, 'A'), fund([20, 20], 0, 'B')]);
    expect(notes).toHaveTextContent('A contributed the most');
    expect(notes).toHaveTextContent('A accounts for 87%');
    expect(notes).not.toHaveTextContent('of growth');
});

it('limits observations and prioritizes a new closing milestone', () => {
    const notes = show([fund([49900, 50001])], '2025-01', 'Month', 1);
    expect(notes).toHaveTextContent('50000');
    expect(notes).not.toHaveTextContent('of growth');
});

it('reports a new high only with enough complete periods', () => {
    const notes = show([fund([100, 100, 100, 100, 120])], '2025-04');
    expect(notes).toHaveTextContent('Highest monthly return');
});

it('does not bridge stale periods when checking records, streaks and milestones', () => {
    const asset = fund([100, 110, 120, 130, 50010]);
    asset.valueHistory.splice(2, 1);
    const notes = show([asset], '2025-04');
    expect(notes).not.toHaveTextContent(/Highest|consecutive|First close/);
});

it('observes recurring savings and gains', () => {
    const notes = show([fund([100, 110, 120, 130], 5)], '2025-03');
    expect(notes).toHaveTextContent('3 consecutive months');
    expect(notes).toHaveTextContent('Net contributions');
});

it('compares with an uninterrupted year of monthly returns', () => {
    const notes = show([fund([...Array(13).fill(100), 90])], '2026-01');
    expect(notes).toHaveTextContent('10.00 percentage points below');
    expect(notes).toHaveTextContent('reduced Total Worth');
});

it.each(['Quarter', 'Year'] as const)('uses the full %s to assess gains', unit => {
    const notes = show(
        [fund([100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220], 2)],
        '2025-01',
        unit
    );
    expect(notes).toHaveTextContent('80% of growth');
});
