/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PrintSheet } from '../../src/ui/print/PrintSheet.tsx';
import { tabs } from '../../src/ui/print/net.ts';
import { fakeScene } from './fakeScene.ts';

afterEach(cleanup);

describe('the printed world', () => {
    it('has a tab for each of the 7 edges that have to be glued', () => {
        expect(new Set(tabs).size).toBe(7);
    });

    it('is the world in front of the camera', () => {
        const fake = fakeScene({ isLoaded: true, bodyId: 'pyrox' });
        render(<PrintSheet scene={fake.scene} />);

        const sheet = document.getElementById('printSheet')!;
        expect(sheet.querySelector('img')!.getAttribute('src')).toBe('/planets/pyrox/print.webp');
        expect(sheet.textContent).toContain('Pyrox');
    });
});
