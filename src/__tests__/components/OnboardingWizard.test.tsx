import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OnboardingWizard from '../../components/OnboardingWizard';
import type { Asset, Person } from '../../types';

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({
        categories: [{ key: 'stocks', label: 'Stocks' }],
        currency: 'USD',
        setCurrency: vi.fn(),
        theme: 'dark',
        setTheme: vi.fn(),
    }),
}));
const { addSnapshotMock } = vi.hoisted(() => ({ addSnapshotMock: vi.fn() }));
vi.mock('../../lib/apiClient', () => ({ ApiClient: { addSnapshot: addSnapshotMock } }));
const addPersonSpy = vi.fn();
const addAssetSpy = vi.fn();
const onCompleteSpy = vi.fn();
const updateAssetSpy = vi.fn();
const onCloseSpy = vi.fn();
const asset: Asset = {
    id: 'a1',
    name: 'Global ETF',
    category: 'stocks',
    ownerId: 'p1',
    purchaseDate: '2026-06-22',
    purchaseAmount: 0,
    currentValue: 0,
    valueHistory: [],
};

function Harness({
    initialPersons = [],
    failPerson = false,
}: {
    initialPersons?: Person[];
    failPerson?: boolean;
}) {
    const [persons, setPersons] = useState(initialPersons);
    const [open, setOpen] = useState(true);
    return (
        <>
            <button onClick={() => setOpen(true)}>Resume</button>
            {open && (
                <OnboardingWizard
                    isOpen
                    persons={persons}
                    onClose={() => {
                        onCloseSpy();
                        setOpen(false);
                    }}
                    onComplete={onCompleteSpy}
                    addPerson={async name => {
                        addPersonSpy(name);
                        if (failPerson) return undefined;
                        const person = { id: 'p1', name };
                        setPersons([person]);
                        return person;
                    }}
                    addAsset={addAssetSpy}
                    updateAsset={updateAssetSpy}
                />
            )}
        </>
    );
}

async function gotoValue(name = 'Global ETF') {
    fireEvent.click(screen.getByTestId('onboarding-person-submit'));
    await screen.findByTestId('onboarding-asset-name-input');
    fireEvent.change(screen.getByTestId('onboarding-asset-name-input'), {
        target: { value: name },
    });
    fireEvent.click(screen.getByTestId('onboarding-asset-submit'));
    await screen.findByTestId('onboarding-value-input');
}

describe('OnboardingWizard', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        addAssetSpy.mockResolvedValue(asset);
        addSnapshotMock.mockResolvedValue(undefined);
        updateAssetSpy.mockResolvedValue(undefined);
    });

    it('starts on portfolio configuration with a usable owner name', () => {
        render(<Harness />);
        expect(screen.getByTestId('onboarding-currency-select')).toBeInTheDocument();
        expect(screen.getByTestId('onboarding-person-input')).toHaveValue('Me');
    });
    it('creates the first owner on Continue and saves the asset only on final submission', async () => {
        render(<Harness />);
        await gotoValue();
        expect(screen.getByTestId('onboarding-value-input')).toHaveAccessibleDescription('USD');
        expect(screen.getByTestId('onboarding-invested-input')).toHaveAccessibleDescription('USD');
        expect(addPersonSpy).toHaveBeenCalledWith('Me');
        expect(addAssetSpy).not.toHaveBeenCalled();
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '5000' },
        });
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        await waitFor(() => expect(onCompleteSpy).toHaveBeenCalled());
        expect(addAssetSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'Global ETF',
                ownerId: 'p1',
                purchaseAmount: 0,
                currentValue: 0,
            })
        );
        expect(addAssetSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                initialValuation: expect.objectContaining({
                    value: 5000,
                    investmentChange: 0,
                    flowKind: 'opening',
                    openingCapital: null,
                }),
            })
        );
        expect(onCloseSpy).toHaveBeenCalled();
    });
    it('shows live Gain/Loss and saves invested capital', async () => {
        render(<Harness />);
        await gotoValue();
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '1200' },
        });
        fireEvent.change(screen.getByTestId('onboarding-invested-input'), {
            target: { value: '1000' },
        });
        expect(screen.getByTestId('onboarding-profit-preview')).toHaveTextContent('+20.00%');
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        await waitFor(() =>
            expect(addAssetSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    initialValuation: expect.objectContaining({
                        value: 1200,
                        investmentChange: 0,
                        flowKind: 'opening',
                        openingCapital: 1000,
                    }),
                })
            )
        );
    });
    it('records actual new funding as a dated Investment Change', async () => {
        render(<Harness />);
        await gotoValue();
        fireEvent.change(screen.getByLabelText('First valuation type'), {
            target: { value: 'external' },
        });
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '1200' },
        });
        fireEvent.change(screen.getByTestId('onboarding-invested-input'), {
            target: { value: '1000' },
        });
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        await waitFor(() =>
            expect(addAssetSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    initialValuation: expect.objectContaining({
                        value: 1200,
                        investmentChange: 1000,
                        flowKind: 'external',
                    }),
                })
            )
        );
    });
    it('can skip the first valuation and create an unvalued asset', async () => {
        render(<Harness />);
        await gotoValue();
        fireEvent.click(screen.getByTestId('onboarding-skip-valuation'));
        await waitFor(() => expect(onCompleteSpy).toHaveBeenCalled());
        expect(addAssetSpy).toHaveBeenCalledWith(
            expect.objectContaining({ currentValue: 0, purchaseAmount: 0 })
        );
        expect(addAssetSpy.mock.calls[0][0]).not.toHaveProperty('initialValuation');
        expect(addSnapshotMock).not.toHaveBeenCalled();
    });
    it('can go back to configuration and reuse an existing owner', async () => {
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} />);
        fireEvent.click(screen.getByTestId('onboarding-person-submit'));
        await screen.findByTestId('onboarding-asset-name-input');
        fireEvent.click(screen.getByTestId('onboarding-back'));
        expect(screen.getByTestId('onboarding-currency-select')).toBeInTheDocument();
        expect(screen.getByLabelText('Owner')).toHaveValue('p1');
        expect(addPersonSpy).not.toHaveBeenCalled();
    });
    it('resumes saved value after closing setup', async () => {
        render(<Harness />);
        await gotoValue();
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '5000' },
        });
        fireEvent.click(screen.getByTestId('onboarding-close'));
        expect(screen.queryByTestId('onboarding-wizard')).toBeNull();
        fireEvent.click(screen.getByText('Resume'));
        expect(screen.getByTestId('onboarding-value-input')).toHaveValue('5000');
        expect(addPersonSpy).toHaveBeenCalledTimes(1);
    });
    it('stays on portfolio configuration and allows retry after an owner failure', async () => {
        render(<Harness failPerson />);
        fireEvent.click(screen.getByTestId('onboarding-person-submit'));
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Could not save your owner'
        );
        expect(screen.getByTestId('onboarding-person-submit')).toBeEnabled();
        expect(addAssetSpy).not.toHaveBeenCalled();
    });
    it('selects an existing owner and custom valuation frequency', async () => {
        render(
            <Harness
                initialPersons={[
                    { id: 'p1', name: 'Me' },
                    { id: 'p2', name: 'Jane' },
                ]}
            />
        );
        fireEvent.click(screen.getByTestId('onboarding-person-submit'));
        const ownerSelect = await screen.findByTestId('onboarding-asset-owner-select');
        fireEvent.change(ownerSelect, { target: { value: 'p2' } });
        fireEvent.click(screen.getByText('Valuation schedule'));
        fireEvent.change(screen.getByLabelText('Valuation frequency'), {
            target: { value: 'annual' },
        });
        fireEvent.change(screen.getByTestId('onboarding-asset-name-input'), {
            target: { value: 'Condo' },
        });
        fireEvent.click(screen.getByTestId('onboarding-asset-submit'));
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '300000' },
        });
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        await waitFor(() =>
            expect(addAssetSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: 'Condo',
                    ownerId: 'p2',
                    valuationFrequency: 'annual',
                })
            )
        );
    });
    it('resumes a legacy draft with an already created asset and retries its valuation', async () => {
        localStorage.setItem(
            'onboardingProgress',
            JSON.stringify({
                step: 'value',
                assetName: asset.name,
                createdAsset: asset,
                ownerId: asset.ownerId,
                value: '5000',
            })
        );
        addSnapshotMock.mockRejectedValueOnce(new Error('offline'));
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} />);
        fireEvent.change(screen.getByTestId('onboarding-value-input'), {
            target: { value: '5000' },
        });
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Could not save your valuation'
        );
        fireEvent.click(screen.getByTestId('onboarding-value-submit'));
        await waitFor(() => expect(onCompleteSpy).toHaveBeenCalled());
        expect(addAssetSpy).not.toHaveBeenCalled();
        expect(addSnapshotMock).toHaveBeenCalledTimes(2);
    });
});
