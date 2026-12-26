import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AddSnapshotModal from '../../components/AddSnapshotModal';
import type { Asset, Person } from '../../types';

// AddSnapshotModal only consumes `currency` from SettingsContext for formatting.
// Stub it so the test exercises the modal's focus behavior in isolation.
vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ currency: 'USD' }),
}));

vi.mock('../../contexts/PrivacyContext', () => ({ usePrivacy: () => ({ isHidden: false }) }));

const PERSON: Person = { id: 'p1', name: 'Me' };

function makeAsset(over: Partial<Asset> = {}): Asset {
    return {
        id: 'a1',
        name: 'Vanguard ETF',
        category: 'etf',
        ownerId: PERSON.id,
        purchaseDate: '2024-01-01',
        purchaseAmount: 1000,
        currentValue: 1200,
        valueHistory: [],
        ...over,
    };
}

describe('AddSnapshotModal', () => {
    it('focuses the Current Value input when opened for a specific asset', () => {
        render(
            <AddSnapshotModal
                isOpen
                onClose={vi.fn()}
                onSubmit={vi.fn()}
                asset={makeAsset()}
                persons={[PERSON]}
            />
        );

        expect(screen.getByTestId('snapshot-value')).toHaveFocus();
    });

    it('does not auto-focus the Current Value input in global mode (asset picker)', () => {
        render(
            <AddSnapshotModal
                isOpen
                onClose={vi.fn()}
                onSubmit={vi.fn()}
                asset={null}
                assets={[makeAsset()]}
                persons={[PERSON]}
            />
        );

        expect(screen.getByTestId('snapshot-value')).not.toHaveFocus();
    });
});

it('previews a historical full withdrawal against the preceding valuation, independent of later snapshots', () => {
    const source = makeAsset({
        currentValue: 400,
        valueHistory: [
            { date: '2025-01-31', value: 100, flowKind: 'opening', openingCapital: 100 },
            { date: '2025-03-31', value: 400, flowKind: 'external' },
        ],
    });
    render(<AddSnapshotModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} asset={source} />);
    fireEvent.change(screen.getByTestId('snapshot-date'), { target: { value: '2025-02-28' } });
    fireEvent.change(screen.getByTestId('snapshot-value'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Investment Change/), { target: { value: '-120' } });
    expect(screen.getByText(/Gain:.*20.*20.00%/)).toBeInTheDocument();
    expect(screen.getByText(/Estimated preview/)).toBeInTheDocument();
});
