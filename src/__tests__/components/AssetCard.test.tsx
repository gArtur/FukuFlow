import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AssetCard from '../../components/AssetCard';
import type { Asset } from '../../types';

vi.mock('../../contexts/PrivacyContext', () => ({
    usePrivacy: () => ({ isHidden: false, formatAmount: (value: number) => `${value} zł` }),
}));

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({ categories: [], theme: 'light' }),
}));

vi.mock('../../contexts/PortfolioPerformanceContext', async () => {
    const { computeAssetGain } = await import('../../utils/assetGain');
    return { usePortfolioPerformanceContext: () => ({ getAssetGain: computeAssetGain }) };
});

const asset: Asset = {
    id: 'asset-1',
    name: 'ETF',
    category: 'etf',
    ownerId: 'p1',
    purchaseDate: '2025-01-01',
    purchaseAmount: 50000,
    currentValue: 59790,
    valueHistory: [],
};

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const execCommandDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand');

afterEach(() => {
    if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
    else Reflect.deleteProperty(navigator, 'clipboard');
    if (execCommandDescriptor)
        Object.defineProperty(document, 'execCommand', execCommandDescriptor);
    else Reflect.deleteProperty(document, 'execCommand');
});

function clickAssetValue(
    clipboard: Pick<Clipboard, 'writeText'> | undefined,
    execCommand: () => boolean
) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    const onCardClick = vi.fn();
    render(
        <AssetCard asset={asset} persons={[]} onCardClick={onCardClick} onAddSnapshot={vi.fn()} />
    );

    const button = screen.getByRole('button', { name: /copy value/i });
    button.focus();
    fireEvent.click(button);
    return { button, onCardClick };
}

describe('AssetCard value copy', () => {
    it.each([undefined, { writeText: vi.fn().mockRejectedValue(new Error('Denied')) }])(
        'copies the raw value when the Clipboard API is unavailable or rejects (%s)',
        async clipboard => {
            const execCommand = vi.fn(() => {
                const field = document.activeElement as HTMLTextAreaElement;
                expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe('59790');
                return true;
            });
            const { button, onCardClick } = clickAssetValue(clipboard, execCommand);

            await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied!'));
            expect(execCommand).toHaveBeenCalledWith('copy');
            expect(onCardClick).not.toHaveBeenCalled();
            expect(document.querySelector('textarea')).toBeNull();
            expect(button).toHaveFocus();
        }
    );

    it('uses the Clipboard API when it succeeds', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        const execCommand = vi.fn(() => false);
        clickAssetValue({ writeText }, execCommand);

        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied!'));
        expect(writeText).toHaveBeenCalledWith('59790');
        expect(execCommand).not.toHaveBeenCalled();
    });

    it('reports a failure when neither method can copy', async () => {
        clickAssetValue(
            undefined,
            vi.fn(() => false)
        );

        await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copy failed'));
        expect(document.querySelector('textarea')).toBeNull();
    });
});
