import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GetStartedHero from '../../components/GetStartedHero';

describe('GetStartedHero', () => {
    it('starts portfolio setup from the primary button', () => {
        const onGetStarted = vi.fn();
        render(<GetStartedHero onGetStarted={onGetStarted} onRestore={vi.fn()} hasOwner={false} />);
        fireEvent.click(screen.getByTestId('get-started-btn'));
        expect(onGetStarted).toHaveBeenCalledTimes(1);
    });
    it('offers backup restoration', () => {
        const onRestore = vi.fn();
        render(<GetStartedHero onGetStarted={vi.fn()} onRestore={onRestore} hasOwner={false} />);
        fireEvent.click(screen.getByText('Restore from backup'));
        expect(onRestore).toHaveBeenCalledTimes(1);
    });
    it('offers to resume an interrupted setup', () => {
        render(<GetStartedHero onGetStarted={vi.fn()} onRestore={vi.fn()} hasOwner hasDraft />);
        expect(screen.getByTestId('get-started-btn')).toHaveTextContent('Continue portfolio setup');
    });
});
