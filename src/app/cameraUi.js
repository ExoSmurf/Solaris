import { hud } from '../config/settings.js';

/**
 * Łączy stary interfejs w HTML ze sceną: dolny pasek i panel informacji.
 * Kolejne części znikają stąd, gdy powstają ich komponenty React.
 * @param {{solarScene: import('../scene/createSolarScene.ts').SolarScene, scrambler: object, infoPanel: object}} deps
 * @returns {void}
 */
export function initCameraUi({ solarScene, scrambler, infoPanel }) {
    const navs = document.getElementById('navs');
    let previous = solarScene.getSnapshot();

    /**
     * Chowa dolny pasek na czas przelotu.
     * @param {import('../scene/createSolarScene.ts').SolarSnapshot} snapshot
     * @returns {void}
     */
    function syncNavs({ isBetweenSystems }) {
        navs.classList.toggle('stowed', isBetweenSystems);
    }

    /**
     * Wypełnia, pokazuje i chowa panel informacji.
     * @param {import('../scene/createSolarScene.ts').SolarSnapshot} snapshot
     * @returns {void}
     */
    function syncInfoPanel({ bodyId, mode }) {
        if (bodyId !== previous.bodyId) infoPanel.update(bodyId);
        if (mode === previous.mode) return;
        if (mode === 'focusLock') infoPanel.preload(bodyId);
        if (mode === 'focused') {
            infoPanel.show();
            infoPanel.fit();
            scrambler.reveal(infoPanel.textElements, hud.scramble.duration, hud.scramble.delay);
        } else {
            scrambler.cancel();
            infoPanel.hide();
        }
    }

    solarScene.subscribe(() => {
        const snapshot = solarScene.getSnapshot();
        syncNavs(snapshot);
        syncInfoPanel(snapshot);
        previous = snapshot;
    });
    syncNavs(previous);
    infoPanel.hide();
}
