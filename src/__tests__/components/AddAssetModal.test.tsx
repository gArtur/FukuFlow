import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddAssetModal from '../../components/AddAssetModal';
import type { Asset } from '../../types';

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ categories: [{ key: 'stocks', label: 'Stocks' }], currency: 'USD' }),
}));

const asset: Asset = {
    id: 'a1',
    name: 'ETF',
    category: 'stocks',
    ownerId: 'p1',
    purchaseDate: '2026-01-01',
    purchaseAmount: 0,
    currentValue: 0,
    valueHistory: [],
};
const onSubmit = vi.fn();
const onClose = vi.fn();
const props = { isOpen: true, persons: [{ id: 'p1', name: 'Me' }], onSubmit, onClose };

function fillName() {
    fireEvent.change(screen.getByTestId('asset-name-input'), { target: { value: 'ETF' } });
}

describe('AddAssetModal initial valuation', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        onSubmit.mockResolvedValue(asset);
    });

    it('can create an asset without a valuation', async () => {
        render(<AddAssetModal {...props} />);
        fillName();
        expect(screen.queryByLabelText('Current value')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('add-asset-submit'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('initialValuation');
    });

    it('includes the opening valuation and optional capital on creation', async () => {
        render(<AddAssetModal {...props} />);
        fillName();
        fireEvent.click(screen.getByRole('button', { name: /Add initial valuation/ }));
        expect(screen.getByTestId('add-asset-submit')).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Current value'), { target: { value: '1200,50' } });
        fireEvent.change(screen.getByLabelText('Invested Capital'), { target: { value: '1000' } });
        fireEvent.change(screen.getByLabelText('Valuation date'), {
            target: { value: '2026-01-01' },
        });
        fireEvent.click(screen.getByTestId('add-asset-submit'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onSubmit).toHaveBeenCalledWith(
            expect.objectContaining({
                initialValuation: expect.objectContaining({
                    value: 1200.5,
                    openingCapital: 1000,
                    flowKind: 'opening',
                    investmentChange: 0,
                    date: '2026-01-01T00:00:00.000Z',
                }),
            })
        );
    });

    it('keeps entered values available when creation fails and permits skipping by collapsing', async () => {
        onSubmit.mockResolvedValueOnce(undefined);
        render(<AddAssetModal {...props} />);
        fillName();
        fireEvent.click(screen.getByRole('button', { name: /Add initial valuation/ }));
        fireEvent.change(screen.getByLabelText('Current value'), { target: { value: '0' } });
        fireEvent.click(screen.getByTestId('add-asset-submit'));
        expect(await screen.findByRole('alert')).toHaveTextContent('Could not create your asset');
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByLabelText('Current value')).toHaveValue('0');
        fireEvent.click(screen.getByRole('button', { name: /Add initial valuation/ }));
        fireEvent.click(screen.getByTestId('add-asset-submit'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onSubmit.mock.calls[1][0]).not.toHaveProperty('initialValuation');
    });

    it('does not show initial valuation fields when editing', () => {
        render(<AddAssetModal {...props} editAsset={asset} />);
        expect(
            screen.queryByRole('button', { name: /Add initial valuation/ })
        ).not.toBeInTheDocument();
    });
});
