import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AddSnapshotModal from '../../components/AddSnapshotModal';
import EditSnapshotModal from '../../components/EditSnapshotModal';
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
    expect(screen.getByRole('status')).toHaveTextContent(/Gain.*\$20\.00.*20\.00%/);
    expect(screen.getByText(/Estimated preview/)).toBeInTheDocument();
});

it('previews the replacement valuation and contribution when editing a historical snapshot', () => {
    const snapshot = {
        id: 2,
        date: '2025-02-28',
        value: 120,
        investmentChange: 20,
        flowKind: 'external' as const,
    };
    const asset = makeAsset({
        valueHistory: [
            { id: 1, date: '2025-01-31', value: 100, flowKind: 'opening', openingCapital: 100 },
            snapshot,
            { id: 3, date: '2025-03-31', value: 400, flowKind: 'external' },
        ],
    });
    render(
        <EditSnapshotModal
            isOpen
            asset={asset}
            snapshot={snapshot}
            onClose={vi.fn()}
            onSubmit={vi.fn()}
            onDelete={vi.fn()}
        />
    );
    fireEvent.change(screen.getByTestId('edit-snapshot-value'), { target: { value: '110' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Loss.*-\$10\.00/);
});

it('previews a second valuation on the opening day with unknown historical capital', () => {
    const source = makeAsset({
        currentValue: 23000,
        purchaseAmount: 0,
        purchaseDate: '2026-12-28',
        valueHistory: [
            { id: 1, date: '2026-12-28', value: 23000, flowKind: 'opening', openingCapital: null },
        ],
    });
    render(<AddSnapshotModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} asset={source} />);
    fireEvent.change(screen.getByTestId('snapshot-date'), { target: { value: '2026-12-28' } });
    fireEvent.change(screen.getByTestId('snapshot-value'), { target: { value: '23100' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Gain.*\$100\.00.*0\.43%/);
});

it('previews same-day gain after subtracting new funding from the preceding snapshot', () => {
    const source = makeAsset({
        currentValue: 1000,
        valueHistory: [
            { id: 1, date: '2025-01-30', value: 800, flowKind: 'opening', openingCapital: 800 },
            { id: 2, date: '2025-01-31', value: 1000, flowKind: 'external' },
        ],
    });
    render(<AddSnapshotModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} asset={source} />);
    fireEvent.change(screen.getByTestId('snapshot-date'), { target: { value: '2025-01-31' } });
    fireEvent.change(screen.getByTestId('snapshot-value'), { target: { value: '1250' } });
    fireEvent.change(screen.getByLabelText(/Investment Change/), { target: { value: '200' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Gain.*\$50\.00.*5\.00%/);
    expect(screen.getByRole('status')).toHaveTextContent('Compared with the previous valuation');
});

it('shows same-day monetary gain with no return when the preceding valuation was zero', () => {
    const source = makeAsset({
        currentValue: 0,
        valueHistory: [
            { id: 1, date: '2025-01-31', value: 0, flowKind: 'opening', openingCapital: 0 },
        ],
    });
    render(<AddSnapshotModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} asset={source} />);
    fireEvent.change(screen.getByTestId('snapshot-date'), { target: { value: '2025-01-31' } });
    fireEvent.change(screen.getByTestId('snapshot-value'), { target: { value: '100' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Gain.*\$100\.00.*Return unavailable/);
});

it('uses the preceding same-day snapshot by ID when editing and excludes later snapshots', () => {
    const snapshot = {
        id: 2,
        date: '2025-01-31T08:00:00Z',
        value: 1200,
        investmentChange: 50,
        flowKind: 'external' as const,
    };
    const asset = makeAsset({
        valueHistory: [
            { id: 3, date: '2025-01-31T09:00:00Z', value: 1400, flowKind: 'external' },
            snapshot,
            {
                id: 1,
                date: '2025-01-31T10:00:00Z',
                value: 1000,
                flowKind: 'opening',
                openingCapital: 1000,
            },
        ],
    });
    render(
        <EditSnapshotModal
            isOpen
            asset={asset}
            snapshot={snapshot}
            onClose={vi.fn()}
            onSubmit={vi.fn()}
            onDelete={vi.fn()}
        />
    );
    fireEvent.change(screen.getByTestId('edit-snapshot-value'), { target: { value: '1100' } });
    expect(screen.getByRole('status')).toHaveTextContent(/Gain.*\$50\.00.*5\.00%/);
});
