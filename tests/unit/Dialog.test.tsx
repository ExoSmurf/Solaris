/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Dialog } from '../../src/ui/dialog/Dialog.tsx';

afterEach(cleanup);

function show() {
    const onClose = vi.fn();
    render(<Dialog id="testDialog" label="Test" onClose={onClose}>text</Dialog>);
    return { onClose, dialog: screen.getByRole<HTMLDialogElement>('dialog', { hidden: true }) };
}

it('tells that the dialog was closed', () => {
    const { onClose, dialog } = show();
    fireEvent(dialog, new Event('close'));
    expect(onClose).toHaveBeenCalledOnce();
});

it('ignores a late close event of a dialog that was opened again', () => {
    const { onClose, dialog } = show();
    dialog.open = true;
    fireEvent(dialog, new Event('close'));
    expect(onClose).not.toHaveBeenCalled();
});
