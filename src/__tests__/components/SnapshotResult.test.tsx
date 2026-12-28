import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SnapshotResult from '../../components/SnapshotResult';

const signedAmount = (value: number) => `+$${value}`;

describe('SnapshotResult', () => {
    it('labels a same-day return estimate visibly and explains its basis', () => {
        render(
            <SnapshotResult
                amount={45}
                rate={0.1875}
                quality="estimated"
                reasons={['same-day-valuation']}
                signedAmount={signedAmount}
            />
        );
        expect(screen.getByText('+$45')).toBeInTheDocument();
        expect(screen.getByText('+0.19%')).toBeInTheDocument();
        expect(screen.getByText('Estimated return')).toBeVisible();
        expect(
            screen.getByTitle(/Compared with the previous valuation on this date/)
        ).toBeInTheDocument();
    });

    it('keeps the unavailable label for a non-positive previous valuation', () => {
        render(
            <SnapshotResult
                amount={50}
                rate={null}
                quality="unavailable"
                reasons={['same-day-valuation', 'non-positive-previous-valuation']}
                signedAmount={signedAmount}
            />
        );
        expect(screen.getByText('+$50')).toBeVisible();
        expect(screen.getByText('Return unavailable')).toBeVisible();
        expect(screen.getByTitle(/The previous valuation must be positive/)).toBeInTheDocument();
    });
});
