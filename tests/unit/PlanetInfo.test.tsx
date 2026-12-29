/** @vitest-environment jsdom */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bodyInfo } from '../../src/config/info.ts';
import { PlanetCards } from '../../src/ui/info/PlanetCards.tsx';
import { PlanetDescription } from '../../src/ui/info/PlanetDescription.tsx';
import { createScrambler } from '../../src/lib/scrambleText.ts';
import { fakeScene } from './fakeScene.ts';

afterEach(cleanup);

function renderInfo(bodyId: string | null) {
    const { scene, update } = fakeScene({ bodyId });
    const { container } = render(<><PlanetCards scene={scene} /><PlanetDescription scene={scene} /></>);
    const text = (id: string) => container.querySelector(`#${id}`)!.textContent;
    return { container, text, visit: (id: string) => act(() => update({ bodyId: id })) };
}

describe('planet info', () => {
    it('shows the data of the current planet and follows the scene', () => {
        const { text, visit } = renderInfo('venus');
        expect(text('name')).toBe('Venus');
        expect(text('id')).toBe('VE-57');
        expect(text('informacjeDiam')).toBe('8,507 Blocks');
        expect(text('informacjeMass')).toBe('760,200 kBl');
        expect(text('informacje')).toBe(bodyInfo.venus.text);
        visit('earth');
        expect(text('name')).toBe('Earth');
        expect(text('informacje')).toBe(bodyInfo.earth.text);
    });

    it('turns <br> and &nbsp; from the data into real line breaks and spaces', () => {
        const { container } = renderInfo('venus');
        const resources = container.querySelector('#informacjeRess')!;
        expect(resources.innerHTML).toBe('Gold,<br>Sand,<br>&nbsp;Lumicite*');
        expect(container.querySelector('#informacjeOrbitalPeriod')!.innerHTML).toBe('Orbital Period:<br>462 Days');
        expect(container.querySelector('#informacjeTemperature')!.innerHTML).toBe('Temperature:<br>352°C / 665.6°F');
        expect(container.querySelector('#informacjeAxialTilt')!.innerHTML).toBe('Axial Tilt:<br>3°');
    });

    it('does not break before loading or on a body without data', () => {
        const { text, visit } = renderInfo(null);
        visit('moon');
        expect(text('name')).toBe('Moon');
        expect(text('informacje')).toBe('');
    });

    it('works together with the scramble animation', () => {
        const { container, text, visit } = renderInfo('venus');
        const scrambler = createScrambler({ now: () => 0, requestFrame: () => 1, cancelFrame: () => {} });
        scrambler.reveal([container], 1);
        expect(container.querySelector('.scramble-run')).not.toBeNull();
        scrambler.cancel();
        visit('earth');
        expect(container.querySelector('.scramble-run')).toBeNull();
        expect(text('name')).toBe('Earth');
        expect(container.querySelector('#informacjeRess')!.innerHTML).toBe(bodyInfo.earth.resources);
    });
});
