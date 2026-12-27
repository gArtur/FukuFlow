import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SnapshotHistory from '../../components/SnapshotHistory';
import type { Asset } from '../../types';

let hidden = false;
vi.mock('../../contexts/PrivacyContext', () => ({
    usePrivacy: () => ({
        isHidden: hidden,
        formatAmount: (n: number) => (hidden ? '••••' : `$${n}`),
    }),
}));

const asset: Asset = {
    id: 'a',
    name: 'Cash',
    ownerId: 'owner',
    category: 'cash',
    currentValue: 0,
    purchaseAmount: -20,
    purchaseDate: '2025-05-31',
    valueHistory: [
        { id: 1, date: '2025-05-31', value: 100, openingCapital: 100, flowKind: 'opening' },
        {
            id: 2,
            date: '2025-06-30',
            value: 0,
            investmentChange: -120,
            flowKind: 'external',
            notes: 'Full withdrawal',
        },
    ],
};

describe('Asset Detail snapshot results', () => {
    it('renders the same legitimate gain and return on desktop and mobile', async () => {
        hidden = false;
        render(
            <SnapshotHistory
                asset={asset}
                onEditSnapshot={vi.fn()}
                onDeleteSnapshot={vi.fn()}
                onOpenImportModal={vi.fn()}
            />
        );
        const table = within(screen.getByRole('table'));
        const [latest, opening] = table.getAllByRole('row').slice(1);
        expect(latest).toHaveTextContent('+20.00%');
        expect(latest).toHaveTextContent('+$20');
        expect(latest).not.toHaveTextContent('-100.00%');
        expect(opening).toHaveTextContent('Return unavailable');
        const mobile = screen.getByRole('button', { name: /Jun 30, 2025.*20.00%/ });
        await userEvent.click(mobile);
        expect(
            screen.getByText('Year to date', { selector: 'dt' }).nextElementSibling
        ).toHaveTextContent('+20.00%');
    });

    it('masks monetary data while retaining the same valid return', async () => {
        hidden = true;
        try {
            render(
                <SnapshotHistory
                    asset={asset}
                    onEditSnapshot={vi.fn()}
                    onDeleteSnapshot={vi.fn()}
                    onOpenImportModal={vi.fn()}
                />
            );
            expect(screen.getByRole('region', { name: 'Snapshot History' })).not.toHaveTextContent(
                '$'
            );
            expect(screen.getByRole('region', { name: 'Snapshot History' })).toHaveTextContent(
                '+20.00%'
            );
            expect(screen.getByRole('region', { name: 'Snapshot History' })).not.toHaveTextContent(
                'Full withdrawal'
            );
        } finally {
            hidden = false;
        }
    });
});
