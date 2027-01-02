/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const openDialogs = vi.hoisted(() => new Set<string>());
vi.mock('../../src/ui/dialog/useDialogOpen.ts', () => ({
    useDialogOpen: (id: string) => openDialogs.has(id),
}));

import { pageTitle } from '../../src/config/site.ts';
import { usePageTitle } from '../../src/ui/navigation/usePageTitle.ts';
import { fakeScene } from './fakeScene.ts';

function Page({ scene, isStarted }: { scene: ReturnType<typeof fakeScene>['scene']; isStarted: boolean }) {
    usePageTitle(scene, isStarted);
    return null;
}

afterEach(() => {
    cleanup();
    openDialogs.clear();
    document.title = '';
});

describe('usePageTitle', () => {
    it('brings back the title that the page had for its address after a dialog closes before the start', () => {
        document.title = pageTitle('Earth');
        const { scene } = fakeScene();
        const { rerender } = render(<Page scene={scene} isStarted={false} />);
        openDialogs.add('galleryDialog');
        rerender(<Page scene={scene} isStarted={false} />);
        expect(document.title).toBe(pageTitle('Gallery'));
        openDialogs.delete('galleryDialog');
        rerender(<Page scene={scene} isStarted={false} />);
        expect(document.title).toBe(pageTitle('Earth'));
    });

    it('shows the planet after the start, and the open dialog over it', () => {
        document.title = pageTitle('Earth');
        const { scene } = fakeScene({ targetIndex: 1, bodyId: 'venus' });
        const { rerender } = render(<Page scene={scene} isStarted={true} />);
        expect(document.title).toBe(pageTitle('Venus'));
        openDialogs.add('commissionDialog');
        rerender(<Page scene={scene} isStarted={true} />);
        expect(document.title).toBe(pageTitle('Commission a world'));
    });
});
