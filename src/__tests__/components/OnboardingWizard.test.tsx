import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import OnboardingWizard from '../../components/OnboardingWizard';
import type { Asset, Person, CreateAssetInput, SnapshotInput } from '../../types';

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: () => ({
        categories: [{ key: 'stocks', label: 'Stocks' }],
        currency: 'USD',
        setCurrency: vi.fn(),
        theme: 'dark',
        setTheme: vi.fn(),
    }),
}));
const { addSnapshotMock, updateSnapshotMock } = vi.hoisted(() => ({
    addSnapshotMock: vi.fn(),
    updateSnapshotMock: vi.fn(),
}));
vi.mock('../../lib/apiClient', () => ({
    ApiClient: { addSnapshot: addSnapshotMock, updateSnapshot: updateSnapshotMock },
}));
const addPersonSpy = vi.fn();
const addAssetSpy = vi.fn();
const onCompleteSpy = vi.fn();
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
    initialAssets = [],
}: {
    initialPersons?: Person[];
    initialAssets?: Asset[];
}) {
    const [persons, setPersons] = useState(initialPersons);
    const [assets, setAssets] = useState(initialAssets);
    const [open, setOpen] = useState(true);
    return (
        <>
            <button onClick={() => setOpen(true)}>Resume</button>
            {open && (
                <OnboardingWizard
                    isOpen
                    persons={persons}
                    assets={assets}
                    onClose={() => {
                        onCloseSpy();
                        setOpen(false);
                    }}
                    onComplete={onCompleteSpy}
                    addPerson={async (name, id) => {
                        if (!(await addPersonSpy(name, id))) return undefined;
                        const person = { id: id!, name };
                        setPersons(previous => [...previous, person]);
                        return person;
                    }}
                    updatePerson={async (id, updates) => {
                        setPersons(previous =>
                            previous.map(person =>
                                person.id === id ? { ...person, ...updates } : person
                            )
                        );
                        return true;
                    }}
                    deletePerson={async id => {
                        setPersons(previous => previous.filter(person => person.id !== id));
                        return true;
                    }}
                    addAsset={async (input: CreateAssetInput) => {
                        if (!(await addAssetSpy(input))) return undefined;
                        const created = {
                            ...input,
                            id: input.id!,
                            currentValue: input.initialValuation?.value ?? 0,
                            valueHistory: input.initialValuation
                                ? [{ ...input.initialValuation, id: 1 }]
                                : [],
                        };
                        setAssets(previous => [...previous, created]);
                        return created;
                    }}
                    updateAsset={async (id, updates) => {
                        setAssets(previous =>
                            previous.map(asset =>
                                asset.id === id ? { ...asset, ...updates } : asset
                            )
                        );
                        return true;
                    }}
                    deleteAsset={async id => {
                        setAssets(previous => previous.filter(asset => asset.id !== id));
                        return true;
                    }}
                    refreshAssets={async () => {
                        const last = addSnapshotMock.mock.calls.at(-1) as
                            [string, SnapshotInput] | undefined;
                        if (last) {
                            try {
                                await addSnapshotMock.mock.results.at(-1)?.value;
                            } catch {
                                return;
                            }
                        }
                        if (last)
                            setAssets(previous =>
                                previous.map(asset =>
                                    asset.id === last[0]
                                        ? {
                                              ...asset,
                                              currentValue: last[1].value,
                                              valueHistory: [{ ...last[1], id: 1 }],
                                          }
                                        : asset
                                )
                            );
                    }}
                />
            )}
        </>
    );
}

const click = (id: string) => fireEvent.click(screen.getByTestId(id));
const change = (id: string, value: string) =>
    fireEvent.change(screen.getByTestId(id), { target: { value } });
async function goToAssets() {
    click('onboarding-preferences-submit');
    click('onboarding-person-submit');
    await screen.findByTestId('onboarding-asset-name-input');
}
async function addNamedAsset(name: string, value?: string) {
    change('onboarding-asset-name-input', name);
    if (value !== undefined) change('onboarding-value-input', value);
    click('onboarding-asset-submit');
    await waitFor(() => expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue(''));
}

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    addPersonSpy.mockResolvedValue(true);
    addAssetSpy.mockResolvedValue(true);
    addSnapshotMock.mockResolvedValue(undefined);
});

describe('OnboardingWizard', () => {
    it('supports adding multiple owners and assets, preserving owner selection and finishing after review', async () => {
        render(<Harness />);
        expect(screen.getByTestId('onboarding-currency-select')).toBeInTheDocument();
        click('onboarding-preferences-submit');
        expect(screen.getByTestId('onboarding-person-input')).toHaveValue('Me');
        click('onboarding-add-person');
        await waitFor(() => expect(screen.getByTestId('onboarding-person-input')).toHaveValue(''));
        change('onboarding-person-input', 'Jane');
        click('onboarding-add-person');
        await waitFor(() => expect(screen.getByTestId('onboarding-person-input')).toHaveValue(''));
        expect(addPersonSpy).toHaveBeenCalledTimes(2);
        click('onboarding-person-submit');
        const owner = await screen.findByTestId('onboarding-asset-owner-select');
        const jane = addPersonSpy.mock.calls[1][1];
        change('onboarding-asset-owner-select', jane);
        await addNamedAsset('Global ETF', '5000');
        expect(owner).toHaveValue(jane);
        await addNamedAsset('Savings', '1000');
        change('onboarding-asset-owner-select', addPersonSpy.mock.calls[0][1]);
        await addNamedAsset('Bonds');
        expect(addAssetSpy).toHaveBeenCalledTimes(3);
        expect(addAssetSpy.mock.calls[0][0]).toMatchObject({
            name: 'Global ETF',
            ownerId: jane,
            initialValuation: {
                value: 5000,
                flowKind: 'opening',
                openingCapital: null,
                investmentChange: 0,
            },
        });
        expect(addAssetSpy.mock.calls[1][0]).toMatchObject({ name: 'Savings', ownerId: jane });
        expect(addAssetSpy.mock.calls[2][0]).not.toHaveProperty('initialValuation');
        expect(screen.getByTestId('onboarding-total-worth')).toHaveTextContent('$6,000.00');
        expect(onCompleteSpy).not.toHaveBeenCalled();
        click('onboarding-review-submit');
        expect(screen.getByText('Your portfolio is ready')).toBeInTheDocument();
        click('onboarding-finish');
        await waitFor(() => expect(onCompleteSpy).toHaveBeenCalledTimes(1));
        expect(onCloseSpy).toHaveBeenCalled();
        expect(localStorage.getItem('onboardingProgress')).toBeNull();
    });
    it('supports a single asset using the Save and review action and preserves valuation semantics', async () => {
        render(<Harness />);
        await goToAssets();
        expect(screen.getByTestId('onboarding-value-input')).toHaveAccessibleDescription('USD');
        change('onboarding-asset-name-input', 'Global ETF');
        change('onboarding-value-input', '1200');
        change('onboarding-invested-input', '1000');
        expect(screen.getByTestId('onboarding-profit-preview')).toHaveTextContent('+20.00%');
        click('onboarding-review-submit');
        await screen.findByText('Your portfolio is ready');
        expect(addAssetSpy.mock.calls[0][0]).toMatchObject({
            initialValuation: {
                value: 1200,
                openingCapital: 1000,
                flowKind: 'opening',
                investmentChange: 0,
            },
        });
    });
    it('records actual new funding as a dated Investment Change and preserves frequency', async () => {
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} />);
        await goToAssets();
        fireEvent.change(screen.getByLabelText('First valuation type'), {
            target: { value: 'external' },
        });
        change('onboarding-asset-name-input', 'Condo');
        fireEvent.change(screen.getByLabelText('Valuation frequency'), {
            target: { value: 'annual' },
        });
        change('onboarding-value-input', '1200');
        change('onboarding-invested-input', '1000');
        click('onboarding-asset-submit');
        await waitFor(() =>
            expect(addAssetSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    valuationFrequency: 'annual',
                    initialValuation: expect.objectContaining({
                        value: 1200,
                        investmentChange: 1000,
                        flowKind: 'external',
                    }),
                })
            )
        );
        expect(addPersonSpy).not.toHaveBeenCalled();
    });
    it('resumes the unsaved form and retains previously created assets', async () => {
        render(<Harness />);
        await goToAssets();
        await addNamedAsset('First', '100');
        change('onboarding-asset-name-input', 'Second');
        change('onboarding-value-input', '5000');
        click('onboarding-close');
        fireEvent.click(screen.getByText('Resume'));
        expect(screen.getByTestId('onboarding-value-input')).toHaveValue('5000');
        expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('Second');
        expect(screen.getByTestId('onboarding-total-worth')).toHaveTextContent('$100.00');
        expect(addPersonSpy).toHaveBeenCalledTimes(1);
    });
    it('retries failed owner and asset creation with the same IDs', async () => {
        addPersonSpy.mockResolvedValueOnce(false);
        addAssetSpy.mockResolvedValueOnce(false);
        render(<Harness />);
        click('onboarding-preferences-submit');
        click('onboarding-person-submit');
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Could not save your owner'
        );
        click('onboarding-person-submit');
        await screen.findByTestId('onboarding-asset-name-input');
        expect(addPersonSpy.mock.calls[0][1]).toBe(addPersonSpy.mock.calls[1][1]);
        change('onboarding-asset-name-input', 'ETF');
        click('onboarding-asset-submit');
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Could not save your asset'
        );
        click('onboarding-close');
        fireEvent.click(screen.getByText('Resume'));
        click('onboarding-asset-submit');
        await waitFor(() =>
            expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('')
        );
        expect(addAssetSpy.mock.calls[0][0].id).toBe(addAssetSpy.mock.calls[1][0].id);
    });
    it('protects people with owned assets from deletion and allows reassigning assets', async () => {
        render(
            <Harness
                initialPersons={[
                    { id: 'p1', name: 'Me' },
                    { id: 'p2', name: 'Jane' },
                ]}
                initialAssets={[asset]}
            />
        );
        click('onboarding-preferences-submit');
        fireEvent.click(screen.getByLabelText('Remove Me'));
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Move or remove'
        );
        click('onboarding-person-submit');
        fireEvent.click(screen.getByLabelText('Edit Global ETF'));
        change('onboarding-asset-owner-select', 'p2');
        click('onboarding-asset-submit');
        await waitFor(() =>
            expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('')
        );
        click('onboarding-back');
        fireEvent.click(screen.getByLabelText('Remove Me'));
        fireEvent.click(within(screen.getByRole('alert', { hidden: true })).getByText('Remove'));
        await waitFor(() => expect(screen.queryByLabelText('Remove Me')).toBeNull());
    });
    it('preserves unsaved changes when the same person or asset is selected again', async () => {
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} initialAssets={[asset]} />);
        click('onboarding-preferences-submit');
        fireEvent.click(screen.getByLabelText('Edit Me'));
        change('onboarding-person-input', 'Alex');
        fireEvent.click(screen.getByLabelText('Edit Me'));
        expect(screen.getByTestId('onboarding-person-input')).toHaveValue('Alex');
        click('onboarding-person-submit');
        await screen.findByTestId('onboarding-asset-name-input');
        fireEvent.click(screen.getByLabelText('Edit Global ETF'));
        change('onboarding-asset-name-input', 'Updated ETF');
        fireEvent.click(screen.getByLabelText('Edit Global ETF'));
        expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('Updated ETF');
    });
    it('does not advance while the name of a pending asset is empty', async () => {
        localStorage.setItem(
            'onboardingProgress',
            JSON.stringify({
                step: 'asset',
                pendingAssetId: 'pending',
                ownerId: asset.ownerId,
                assetName: '',
            })
        );
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} initialAssets={[asset]} />);
        click('onboarding-review-submit');
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Enter an asset name'
        );
        expect(screen.getByTestId('onboarding-asset-name-input')).toBeInTheDocument();
    });
    it('does not re-add the owner when going back from a legacy draft', async () => {
        localStorage.setItem(
            'onboardingProgress',
            JSON.stringify({ step: 'asset', personName: 'Me', ownerId: 'p1' })
        );
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} />);
        click('onboarding-back');
        expect(screen.getByTestId('onboarding-person-input')).toHaveValue('');
        click('onboarding-person-submit');
        await screen.findByTestId('onboarding-asset-name-input');
        expect(addPersonSpy).not.toHaveBeenCalled();
    });
    it('reconciles an asset that was committed before its response was lost', async () => {
        localStorage.setItem(
            'onboardingProgress',
            JSON.stringify({
                step: 'asset',
                pendingAssetId: asset.id,
                ownerId: asset.ownerId,
                assetName: 'Updated ETF',
                value: '800',
                invested: '600',
                date: '2026-06-22',
            })
        );
        render(
            <Harness
                initialPersons={[{ id: 'p1', name: 'Me' }]}
                initialAssets={[
                    {
                        ...asset,
                        currentValue: 500,
                        valueHistory: [
                            {
                                id: 12,
                                value: 500,
                                date: '2026-06-22',
                                flowKind: 'opening',
                                openingCapital: null,
                            },
                        ],
                    },
                ]}
            />
        );
        click('onboarding-asset-submit');
        await waitFor(() =>
            expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('')
        );
        expect(addAssetSpy).not.toHaveBeenCalled();
        expect(updateSnapshotMock).toHaveBeenCalledWith(
            12,
            expect.objectContaining({ value: 800, openingCapital: 600, flowKind: 'opening' })
        );
        expect(screen.getByText('Updated ETF')).toBeInTheDocument();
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
        render(<Harness initialPersons={[{ id: 'p1', name: 'Me' }]} initialAssets={[asset]} />);
        click('onboarding-asset-submit');
        expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
            'Could not save your asset'
        );
        click('onboarding-asset-submit');
        await waitFor(() =>
            expect(screen.getByTestId('onboarding-asset-name-input')).toHaveValue('')
        );
        expect(addAssetSpy).not.toHaveBeenCalled();
        expect(addSnapshotMock).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId('onboarding-total-worth')).toHaveTextContent('$5,000.00');
    });
});
