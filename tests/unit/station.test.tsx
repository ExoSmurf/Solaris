/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadIssPhotos, readDescription } from '../../src/lib/issPhotos.ts';
import { StationPanel } from '../../src/ui/planet/StationPanel.tsx';
import { fakeScene } from './fakeScene.ts';

const item = (id: string, date: string) => ({
    data: [{ nasa_id: id, title: `Photo ${id}`, description: `${id} (Dec. 20, 2026) --- City lights glow. Credit: NASA/Anil Menon`, date_created: `${date}T00:00:00Z` }],
    links: ['large', 'small'].map((size) => ({ href: `http://images-assets.nasa.gov/${id}~${size}.jpg` })),
});

/** Every call answers with the photos of the next month back. */
function answer(...months: ReturnType<typeof item>[][]) {
    const fetched = vi.fn<(address: string) => Promise<Response>>(async () => Response.json({ collection: { items: months.shift() ?? [] } }));
    vi.stubGlobal('fetch', fetched);
    return fetched;
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('loadIssPhotos', () => {
    it('goes back month by month until it has three photos, from the newest', async () => {
        const fetched = answer([item('iss9', '2027-01-02')], [item('iss6', '2026-12-13'), item('iss8', '2026-12-20'), item('jsc7', '2026-12-19'), item('iss7', '2026-12-16')]);
        const photos = await loadIssPhotos(new Date('2027-01-31T12:00:00Z'));
        expect(photos.map(({ id }) => id)).toEqual(['iss9', 'iss8', 'iss7']);
        expect(photos[1]).toMatchObject({ day: 'Dec 20, 2026', text: 'City lights glow.', small: 'https://images-assets.nasa.gov/iss8~small.jpg' });
        const asked = fetched.mock.calls.map(([address]) => new URL(address).searchParams.get('description'));
        expect(asked).toEqual(['Jan 2027 orbited miles above', 'Dec 2026 orbited miles above']);
    });

    it('keeps a text that has no number or author', () => {
        expect(readDescription('Only a text.')).toBe('Only a text.');
        expect(readDescription()).toBe('');
    });
});

describe('StationPanel', () => {
    it('says when there is no signal, and tries again', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
        render(<StationPanel scene={fakeScene().scene} />);
        await screen.findByText('No signal from the station.');
        answer([item('iss1', '2026-12-01'), item('iss2', '2026-12-02'), item('iss3', '2026-12-03')]);
        fireEvent.click(screen.getByText('Try again'));
        expect(await screen.findByText('Photo iss3')).toBeTruthy();
    });

    it('goes through the photos that are already here, and back to Earth', async () => {
        const { scene, showVisitor } = fakeScene();
        render(<StationPanel scene={scene} />);
        expect(await screen.findByText('Photo iss3')).toBeTruthy();
        fireEvent.keyDown(document.body, { key: 'ArrowDown' });
        expect(screen.getByText('Photo iss2')).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Photo iss1'));
        expect(screen.getByText('Open at NASA').getAttribute('href')).toBe('https://images.nasa.gov/details/iss1');
        fireEvent.click(screen.getByText('Back to Earth'));
        expect(showVisitor).toHaveBeenCalledWith(false);
    });
});
