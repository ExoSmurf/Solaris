/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTopDialog, openDialogWithHistory, syncClosedDialog } from '../../src/ui/dialog/dialogHistory.ts';
import { Gallery } from '../../src/ui/gallery/Gallery.tsx';

vi.mock('../../src/ui/dialog/dialogHistory.ts', () => ({
    openDialogWithHistory: vi.fn(),
    closeTopDialog: vi.fn(),
    syncClosedDialog: vi.fn(),
}));

let highRes: { src: string; onload: () => void }[];

beforeEach(() => {
    highRes = [];
    vi.stubGlobal('Image', class {
        src = '';
        onload = () => {};
        constructor() {
            highRes.push(this);
        }
    });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

function renderGallery() {
    const { container } = render(<Gallery />);
    const thumbnails = [...container.querySelectorAll<HTMLImageElement>('#masterGalleryGrid img')];
    const viewer = container.querySelector<HTMLImageElement>('#galleryImageDialogImg')!;
    return { container, thumbnails, viewer };
}

describe('Gallery', () => {
    it('opens with the button and shows every image', () => {
        const { thumbnails } = renderGallery();
        fireEvent.click(screen.getByText('Gallery'));
        expect(openDialogWithHistory).toHaveBeenCalledWith('masterGalleryDialog');
        expect(thumbnails).toHaveLength(16);
        expect(thumbnails.every((img) => img.loading === 'lazy' || img.getAttribute('loading') === 'lazy')).toBe(true);
    });

    it('shows a clicked image and swaps it for the high-res version', () => {
        const { thumbnails, viewer } = renderGallery();
        const src = thumbnails[0].getAttribute('src')!;
        fireEvent.click(thumbnails[0]);
        expect(openDialogWithHistory).toHaveBeenCalledWith('galleryImageDialog');
        expect(viewer.getAttribute('src')).toBe(src);
        expect(highRes[0].src).toBe(src.replace('.webp', '2.webp'));
        act(() => highRes[0].onload());
        expect(viewer.getAttribute('src')).toBe(highRes[0].src);
    });

    it('ignores a high-res version that arrives after closing or after another image', () => {
        const { container, thumbnails, viewer } = renderGallery();
        fireEvent.click(thumbnails[0]);
        fireEvent(container.querySelector('#galleryImageDialog')!, new Event('close'));
        expect(viewer.getAttribute('src')).toBeNull();
        fireEvent.click(thumbnails[1]);
        act(() => highRes[0].onload());
        expect(viewer.getAttribute('src')).toBe(thumbnails[1].getAttribute('src'));
    });

    it('closes only the image window, not the gallery behind it', () => {
        const { container } = renderGallery();
        const viewerDialog = container.querySelector('#galleryImageDialog')!;
        fireEvent(viewerDialog, new Event('close'));
        expect(vi.mocked(syncClosedDialog).mock.calls).toEqual([[viewerDialog]]);
    });

    it('has a close button in both windows', () => {
        const { container } = renderGallery();
        fireEvent.click(container.querySelector('#naviHoldersDialogImg svg')!);
        fireEvent.click(container.querySelector('#naviHoldersMaster svg')!);
        expect(closeTopDialog).toHaveBeenCalledTimes(2);
    });
});
