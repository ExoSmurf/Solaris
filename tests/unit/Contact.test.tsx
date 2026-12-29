/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Contact } from '../../src/ui/contact/Contact.tsx';
import { closeTopDialog, openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({
    openDialogWithHistory: vi.fn(),
    closeTopDialog: vi.fn(),
    syncClosedDialog: vi.fn(),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('Contact', () => {
    it('opens the dialog with the button and closes it with X', () => {
        const { container } = render(<Contact />);
        expect(container.querySelector('dialog')!.id).toBe('contactDialog');
        fireEvent.click(screen.getByRole('button', { name: 'Contact' }));
        expect(openDialogWithHistory).toHaveBeenCalledWith('contactDialog');
        fireEvent.click(container.querySelector('#svgCloseContact')!);
        expect(closeTopDialog).toHaveBeenCalledTimes(1);
    });

    it('leaves closing with Escape to the app', () => {
        const { container } = render(<Contact />);
        const cancel = new Event('cancel', { cancelable: true });
        container.querySelector('dialog')!.dispatchEvent(cancel);
        expect(cancel.defaultPrevented).toBe(true);
    });

    it('links to the Discord server', () => {
        render(<Contact />);
        expect(screen.getByText('https://discord.gg/ATgG96j2z6').getAttribute('href')).toBe('https://discord.gg/ATgG96j2z6');
    });
});
