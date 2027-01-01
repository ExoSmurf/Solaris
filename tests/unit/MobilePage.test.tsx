/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import { reviewGroups, reviews } from '../../src/config/reviews.ts';
import { surveys } from '../../src/config/surveys.ts';
import { openDialogWithHistory } from '../../src/ui/dialog/dialogHistory.ts';
import { MobilePage } from '../../src/ui/mobile/MobilePage.tsx';
import { mappedWorlds, unmappedWorlds } from '../../src/ui/mobile/worlds.ts';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({ openDialogWithHistory: vi.fn(), closeTopDialog: vi.fn(), syncClosedDialog: vi.fn(), subscribeToDialogs: () => () => {}, isDialogOpen: () => false, hasOpenDialog: () => false }));

const requested: { src: string }[] = [];
const button = (name: string | RegExp) => screen.getByRole('button', { name, hidden: true });
const imageOf = (alt: string) => screen.getByAltText<HTMLImageElement>(`${alt}:`, { exact: false });

beforeEach(() => {
    requested.length = 0;
    vi.stubGlobal('Image', class {
        src = '';
        onload = null;
        constructor() {
            requested.push(this);
        }
    });
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 200));
    render(<MobilePage />);
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('worlds on the phone', () => {
    it('shows every render from the config, the richest world first', () => {
        const total = Object.values(bodyInfo).flatMap(({ images = [] }) => images).length;
        expect(screen.getAllByRole('button', { name: /^Open .+ render/ })).toHaveLength(total);
        expect(screen.getByText(`${total} renders from ${mappedWorlds.length} worlds`)).toBeTruthy();
        const counts = mappedWorlds.map(({ renders }) => renders.length);
        expect(counts).toEqual([...counts].sort((a, b) => b - a));
    });

    it('puts worlds without renders on one card, without the Sun, the black hole and the moon', () => {
        expect(unmappedWorlds.map(({ id }) => id)).toEqual(Object.keys(surveys));
        const card = screen.getByRole('region', { name: 'Not mapped yet' });
        expect(within(card).getByText('No renders yet. Got an idea for one?')).toBeTruthy();
        expect(within(card).getAllByRole('listitem')).toHaveLength(5);
    });
});

describe('open render', () => {
    it('requests the high resolution version of the open render only', () => {
        expect(requested).toHaveLength(0);
        fireEvent.click(button('Open Earth, render 3 of 8'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('phoneViewer');
        expect(new Set(requested.map(({ src }) => src))).toEqual(new Set(['/renders/earth/forest-cliffs-fallen-trunks-hd.webp']));
    });

    it('opens from a link, over its world', () => {
        cleanup();
        HTMLElement.prototype.scrollIntoView = vi.fn();
        history.replaceState(null, '', '/mobile.html#earth/forest-cliffs-fallen-trunks');
        render(<MobilePage />);
        expect(imageOf('Earth, render 3 of 8')).toBeTruthy();
        expect(openDialogWithHistory).toHaveBeenCalledWith('phoneViewer');
        expect(location.pathname + location.hash).toBe('/mobile.html#earth');
        history.replaceState(null, '', '/');
    });

    it('changes after a swipe, but not after a short or a vertical move', () => {
        fireEvent.click(button('Open Earth, render 3 of 8'));
        function swipe(alt: string, clientX: number, clientY: number) {
            const box = imageOf(alt).parentElement!;
            fireEvent.pointerDown(box, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 100 });
            fireEvent.pointerMove(box, { pointerId: 1, pointerType: 'touch', clientX, clientY });
            fireEvent.pointerUp(box, { pointerId: 1, pointerType: 'touch', clientX, clientY });
        }
        swipe('Earth, render 3 of 8', 180, 100);
        swipe('Earth, render 3 of 8', 140, 10);
        swipe('Earth, render 3 of 8', 100, 110);
        swipe('Earth, render 4 of 8', 300, 110);
        expect(imageOf('Earth, render 3 of 8')).toBeTruthy();
    });

    it('follows the finger to the side and eases back after a short move', () => {
        fireEvent.click(button('Open Earth, render 3 of 8'));
        const image = imageOf('Earth, render 3 of 8');
        const box = image.parentElement!;
        const finger = (clientX: number) => ({ pointerId: 1, pointerType: 'touch', clientX, clientY: 100 });
        fireEvent.pointerDown(box, finger(200));
        fireEvent.pointerMove(box, finger(170));
        expect(image.style.transform).toBe('translate(-30px) scale(1)');
        expect(image.dataset.eased).toBe('false');
        fireEvent.pointerUp(box, finger(170));
        expect(image.style.transform).toBe('translate(0px) scale(1)');
        expect(image.dataset.eased).toBe('true');
    });

    it('zooms with two fingers, also when they move slowly', () => {
        fireEvent.click(button('Open Earth, render 3 of 8'));
        const image = imageOf('Earth, render 3 of 8');
        const box = image.parentElement!;
        const finger = (pointerId: number, clientX: number) => ({ pointerId, pointerType: 'touch', clientX, clientY: 100 });
        fireEvent.pointerDown(box, finger(1, 150));
        fireEvent.pointerDown(box, finger(2, 250));
        for (let x = 251; x <= 350; x++) fireEvent.pointerMove(box, finger(2, x));
        expect(image.style.transform).toContain('scale(2)');
        fireEvent.pointerUp(box, finger(2, 350));
        fireEvent.pointerUp(box, finger(1, 150));
        expect(imageOf('Earth, render 3 of 8').style.transform).toContain('scale(2)');
    });

    it('goes to the brief as a reference, and stays there until it is removed', () => {
        fireEvent.click(button('Open Earth, render 3 of 8'));
        fireEvent.click(button('I want one like this'));
        expect(openDialogWithHistory).toHaveBeenLastCalledWith('phoneViewer');
        fireEvent.click(button('Commission (1)'));
        expect(openDialogWithHistory).toHaveBeenLastCalledWith('commissionDialog');
        fireEvent.click(button('Commission a world (1)'));
        fireEvent.click(button('Remove Earth, render 3 of 8'));
        expect(screen.queryByText('Add another')).toBeNull();
    });
});

describe('reviews on the phone', () => {
    it('quotes three reviews on the page and all groups in the window', () => {
        const section = screen.getByRole('region', { name: 'What clients say' });
        const quotes = [...section.querySelectorAll('blockquote')].map(({ textContent }) => textContent);
        const grouped = reviewGroups.flatMap((group) => group.reviews);
        expect(quotes).toEqual([...reviews.slice(0, 3), ...grouped].map(({ quote }) => quote));
        fireEvent.click(button('More reviews'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('reviewsDialog');
    });
});
