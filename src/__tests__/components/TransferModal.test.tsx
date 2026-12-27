import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { Asset, ValueEntry } from '../../types';
import TransferModal from '../../components/TransferModal';

vi.mock('../../contexts/SettingsContext', () => ({ useSettings: () => ({ currency: 'PLN' }) }));

const asset = (
    id: string,
    valueHistory: ValueEntry[] = [{ date: '2024-01-01', value: 100 }]
): Asset => ({
    id,
    name: id,
    ownerId: id,
    category: 'cash',
    currentValue: 100,
    purchaseAmount: 100,
    purchaseDate: '2024-01-01',
    valueHistory,
});
const persons = [
    { id: 'a', name: 'Owner A' },
    { id: 'b', name: 'Owner B' },
];
const fields = {
    'Source asset': 'a',
    'Destination asset': 'b',
    'Transfer amount': '25,50',
    'Departure date': '2024-02-01',
    'Arrival date': '2024-02-03',
};

describe('TransferModal', () => {
    it('saves both legs in one request and retries the same transfer id after failure', async () => {
        const save = vi
            .fn()
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce(undefined);
        const close = vi.fn();
        render(
            <TransferModal
                id="pair"
                assets={[
                    asset('a', [
                        { date: '2024-01-01', value: 100 },
                        { date: '2024-03-01', value: 900 },
                    ]),
                    asset('b'),
                ]}
                persons={persons}
                onSave={save}
                onDelete={vi.fn()}
                onClose={close}
            />
        );
        for (const [label, value] of Object.entries(fields))
            fireEvent.change(screen.getByLabelText(label), { target: { value } });
        for (const label of [
            'Transfer amount',
            'Source value after transfer',
            'Destination value after transfer',
        ]) {
            expect(screen.getByLabelText(label)).toHaveAccessibleDescription('z\u0142');
            expect(screen.getByLabelText(label)).toHaveAttribute('inputmode', 'decimal');
        }
        expect(screen.getByLabelText('Source value after transfer')).toHaveValue('74.5');
        expect(screen.getByLabelText('Destination value after transfer')).toHaveValue('125.5');
        fireEvent.change(screen.getByLabelText('Transfer amount'), { target: { value: '30' } });
        expect(screen.getByLabelText('Source value after transfer')).toHaveValue('70');
        expect(screen.getByLabelText('Destination value after transfer')).toHaveValue('130');
        fireEvent.change(screen.getByLabelText('Source value after transfer'), {
            target: { value: '72,25' },
        });
        fireEvent.change(screen.getByLabelText('Transfer amount'), { target: { value: '25' } });
        expect(screen.getByLabelText('Source value after transfer')).toHaveValue('72,25');
        fireEvent.click(screen.getByRole('button', { name: 'Reset source estimate' }));
        expect(screen.getByLabelText('Source value after transfer')).toHaveValue('75');
        fireEvent.change(screen.getByLabelText('Transfer amount'), { target: { value: ',' } });
        expect(screen.getByRole('button', { name: 'Save transfer' })).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Transfer amount'), { target: { value: '25,50' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save transfer' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Offline');
        expect(close).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Save transfer' }));
        await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
        const expected = {
            sourceAssetId: 'a',
            destinationAssetId: 'b',
            sourceDate: '2024-02-01',
            destinationDate: '2024-02-03',
            amount: 25.5,
            sourceValue: 74.5,
            destinationValue: 125.5,
            notes: '',
        };
        expect(save.mock.calls).toEqual([
            ['pair', expected],
            ['pair', expected],
        ]);
    });

    it('loads both linked legs for editing', async () => {
        const save = vi.fn().mockResolvedValue(undefined);
        const source = asset('a', [
            { date: '2024-01-01', value: 100 },
            {
                date: '2024-02-01',
                value: 75,
                investmentChange: -25,
                transferId: 'pair',
                flowKind: 'transfer',
            },
        ]);
        const destination = asset('b', [
            { date: '2024-01-01', value: 100 },
            {
                date: '2024-02-03',
                value: 125,
                investmentChange: 25,
                transferId: 'pair',
                flowKind: 'transfer',
            },
        ]);
        render(
            <TransferModal
                id="pair"
                editing
                assets={[source, destination]}
                persons={persons}
                onSave={save}
                onDelete={vi.fn()}
                onClose={vi.fn()}
            />
        );
        expect(screen.getByLabelText('Source asset')).toHaveValue('a');
        expect(screen.getByLabelText('Destination asset')).toHaveValue('b');
        fireEvent.change(screen.getByLabelText('Transfer amount'), { target: { value: '30' } });
        fireEvent.change(screen.getByLabelText('Destination value after transfer'), {
            target: { value: '125,75' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save transfer' }));
        await waitFor(() =>
            expect(save).toHaveBeenCalledWith(
                'pair',
                expect.objectContaining({ amount: 30, sourceValue: 75, destinationValue: 125.75 })
            )
        );
    });
});
