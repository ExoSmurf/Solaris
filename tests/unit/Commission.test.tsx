/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rendersOf } from '../../src/lib/renders.ts';
import { Commission } from '../../src/ui/commission/Commission.tsx';
import { ReviewStrip } from '../../src/ui/commission/ReviewStrip.tsx';
import { closeTopDialog } from '../../src/ui/dialog/dialogHistory.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ closeTopDialog: vi.fn(), syncClosedDialog: vi.fn() }));

const earthRender = rendersOf('earth')[2];
const writeText = vi.fn();
const press = (name: string) => act(async () => fireEvent.click(screen.getByText(name)));

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe('Commission', () => {
    it('copies the brief with the liked render and walks through the steps', async () => {
        render(<Commission reference={earthRender} onRemoveReference={() => {}} />);
        fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'A big desert' } });
        await press('Copy and continue');
        expect(writeText).toHaveBeenCalledWith('Reference: Earth, render 3 of 8\nA big desert');
        expect(screen.getByText('Open Discord server').getAttribute('href')).toBe('https://discord.gg/ATgG96j2z6');
        await press('Copy nick');
        expect(writeText).toHaveBeenLastCalledWith('0x024_');
        await press('Next');
        expect(screen.getByText('What happens next')).toBeTruthy();
        await press('Done');
        expect(closeTopDialog).toHaveBeenCalledTimes(1);
    });

    it('says so when the brief could not be copied, and keeps the text', async () => {
        writeText.mockRejectedValue(new Error('denied'));
        render(<Commission reference={null} onRemoveReference={() => {}} />);
        fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'A big desert' } });
        await press('Copy and continue');
        expect(screen.getByText(/Could not copy/)).toBeTruthy();
        await press('Back');
        expect((screen.getByLabelText('Brief') as HTMLTextAreaElement).value).toBe('A big desert');
    });

    it('starts from the first step when opened again', async () => {
        const { container } = render(<Commission reference={null} onRemoveReference={() => {}} />);
        await press('Copy and continue');
        fireEvent(container.querySelector('dialog')!, new Event('close'));
        expect(screen.getByText('What do you need?')).toBeTruthy();
    });
});

describe('ReviewStrip', () => {
    const reviews = [{ quote: 'First', author: 'A', year: 2020 }, { quote: 'Second', author: 'B', year: 2021 }];

    it('shows the next review after each flight and starts over at the end', () => {
        render(<ReviewStrip reviews={reviews} />);
        for (const quote of ['First', 'Second']) {
            fireEvent(screen.getByText(quote).parentElement!, new Event('webkitAnimationEnd', { bubbles: true }));
        }
        expect(screen.getByText('First')).toBeTruthy();
    });

    it('pauses on click and is absent without reviews', () => {
        const { container, rerender } = render(<ReviewStrip reviews={reviews} />);
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
        rerender(<ReviewStrip reviews={[]} />);
        expect(container.innerHTML).toBe('');
    });
});
