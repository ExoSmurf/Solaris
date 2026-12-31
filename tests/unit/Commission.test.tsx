/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addRender, removeRender, rendersOf } from '../../src/lib/renders.ts';
import { Commission } from '../../src/ui/commission/Commission.tsx';
import { ReviewStrip } from '../../src/ui/commission/ReviewStrip.tsx';
import { closeTopDialog } from '../../src/ui/dialog/dialogHistory.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ closeTopDialog: vi.fn(), syncClosedDialog: vi.fn(), subscribeToDialogs: () => () => {}, isDialogOpen: () => false }));

const earthRender = rendersOf('earth')[2];
const writeText = vi.fn();
const press = (name: string) => act(async () => fireEvent.click(screen.getByText(name)));

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
});

describe('Commission', () => {
    it('copies the brief with the liked render and walks through the steps', async () => {
        render(<Commission references={[earthRender]} onRemoveReference={() => {}} onAddReference={() => {}} />);
        const field = screen.getByLabelText<HTMLTextAreaElement>('Brief');
        expect(field.value).toMatch(/^Reference: Earth, render 3 of 8\nPurpose/);
        fireEvent.change(field, { target: { value: 'Reference: Earth, render 3 of 8\nA big desert' } });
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
        render(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} />);
        fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'A big desert' } });
        await press('Copy and continue');
        expect(screen.getByText(/Could not copy/)).toBeTruthy();
        await press('Back');
        expect((screen.getByLabelText('Brief') as HTMLTextAreaElement).value).toBe('A big desert');
    });

    it('remembers what the client wrote for the next visit, without the liked render', () => {
        const { unmount } = render(<Commission references={[earthRender]} onRemoveReference={() => {}} onAddReference={() => {}} />);
        fireEvent.change(screen.getByLabelText('Brief'), { target: { value: 'Reference: Earth, render 3 of 8\nA big desert' } });
        unmount();
        render(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} />);
        expect((screen.getByLabelText('Brief') as HTMLTextAreaElement).value).toBe('A big desert');
    });

    it('adds the cooked world to the brief and gives its picture with separate buttons', async () => {
        const world = { name: 'Cold mirror', shape: 'Lake cliff', blocks: 'calcite 40%, moss 20%', picture: new Blob(['x'], { type: 'image/png' }), url: 'blob:world' };
        const onRemoveWorld = vi.fn();
        render(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} world={world} onRemoveWorld={onRemoveWorld} onOpenKitchen={async () => {}} />);
        await press('Remove');
        expect(onRemoveWorld).toHaveBeenCalledTimes(1);
        const field = screen.getByLabelText<HTMLTextAreaElement>('Brief');
        expect(field.value).toMatch(/^My sketch: Cold mirror\nShape: Lake cliff\nMain blocks: calcite 40%, moss 20%\nPurpose/);
        const brief = `${field.value} For a server`;
        fireEvent.change(field, { target: { value: brief } });
        await press('Copy and continue');
        expect(writeText).toHaveBeenCalledWith(brief);
        expect(screen.getByText('Save picture').getAttribute('download')).toBe('cold-mirror.png');
        await press('Copy picture');
        expect(screen.getByText('Could not copy. Save it instead')).toBeTruthy();
        await press('Copy brief again');
        expect(writeText).toHaveBeenLastCalledWith(brief);
    });

    it('keeps several liked renders, each with its own line and button', () => {
        const onRemove = vi.fn();
        const onAdd = vi.fn();
        const liked = [earthRender, rendersOf('venus')[0]];
        render(<Commission references={liked} onRemoveReference={onRemove} onAddReference={onAdd} />);
        expect(screen.getByLabelText<HTMLTextAreaElement>('Brief').value).toMatch(/^Reference: Earth, render 3 of 8\nReference: Venus, render 1 of 5\nPurpose/);
        fireEvent.click(screen.getByLabelText('Remove Venus, render 1 of 5'));
        expect(onRemove).toHaveBeenCalledWith(liked[1]);
        fireEvent.click(screen.getByText('Add another'));
        expect(onAdd).toHaveBeenCalledTimes(1);
        expect(addRender(liked, { ...earthRender })).toBe(liked);
        expect(removeRender(liked, { ...earthRender })).toEqual([liked[1]]);
    });

    it('replaces only its own line when the client likes another render, and removes it with the render', () => {
        const page = (...references: (typeof earthRender)[]) => <Commission references={references} onRemoveReference={() => {}} onAddReference={() => {}} />;
        const { rerender } = render(page(earthRender));
        const field = screen.getByLabelText<HTMLTextAreaElement>('Brief');
        fireEvent.change(field, { target: { value: `${field.value} soon` } });
        rerender(page({ ...earthRender, number: 4 }));
        expect(field.value).toMatch(/^Reference: Earth, render 4 of 8\nPurpose[^]* soon$/);
        rerender(page());
        expect(field.value).toMatch(/^Purpose[^]* soon$/);
    });

    it('offers the kitchen only where it can be opened, and says when it fails', async () => {
        const { rerender } = render(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} />);
        expect(screen.queryByText('Open the kitchen')).toBeNull();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        rerender(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} onOpenKitchen={() => Promise.reject(new Error('no file'))} />);
        await press('Open the kitchen');
        expect(screen.getByText('Try again')).toBeTruthy();
    });

    it('starts from the first step when opened again', async () => {
        const { container } = render(<Commission references={[]} onRemoveReference={() => {}} onAddReference={() => {}} />);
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
