import { paths } from '../config/settings.js';
import { scaledHud } from '../ui/uiScale.js';
import { fitTextToWidth } from '../ui/fitText.js';
import { planetImageUrls } from '../ui/preloadImages.js';
import { openDialogWithHistory } from '../ui/dialogHistory.js';
import { bodyInfo } from '../config/info.js';
import { setupZoomPan } from './zoomPan.js';

const FITTED_INFO_IDS = [
    'name',
    'id',
    'informacjeDiam',
    'informacjeMass',
    'informacjeRess',
    'informacjeOrbitalPeriod',
    'informacjeTemperature',
    'informacjeAxialTilt',
];
const INFO_PANEL_IDS = ['inspekcja', 'inspekcjaDane', 'container'];

/**
 * Panel informacji o wybranej planecie: tekst, parametry, zdjęcia i miniatury w dialogu.
 * @param {{slideshow: object, imagePreloader: object}} deps
 * @returns {object} sterowanie panelem
 */
export function createInfoPanel({ slideshow, imagePreloader }) {
    const el = (id) => document.getElementById(id);
    const zdjeciaDiv = el('zdjecia');
    const rowDiv = el('row');
    setupZoomPan(el('dialogImg'));

    /**
     * Usuwa wygenerowane zdjęcia i miniatury oraz czyści pokaz.
     * @returns {void}
     */
    function clear() {
        for (const node of Array.from(document.getElementsByClassName('removable'))) node.remove();
        slideshow.reset();
    }

    /**
     * Wypełnia panel danymi planety.
     * @param {string} bodyId - id ciała z config/systems.js
     * @returns {void}
     */
    function update(bodyId) {
        clear();
        const planet = bodyInfo[bodyId];
        el('name').innerText = planet.name;
        el('informacje').innerText = planet.text;
        el('id').innerText = planet.code;
        el('informacjeDiam').innerText = planet.diameter;
        el('informacjeMass').innerText = planet.mass;
        el('informacjeRess').innerHTML = planet.resources;
        el('informacjeOrbitalPeriod').innerHTML = planet.orbitalPeriod;
        el('informacjeTemperature').innerHTML = planet.temperature;
        el('informacjeAxialTilt').innerHTML = planet.axialTilt;

        (planet.images ?? []).forEach((image, i) => {
            const src = paths.images + image + '.webp';

            const slideDiv = document.createElement('div');
            slideDiv.classList.add('slides', 'removable');
            if (i === 0) slideDiv.classList.add('wyswietlanie');
            const slideImg = document.createElement('img');
            slideImg.src = src;
            slideImg.classList.add('zdjecia', 'removable');
            slideImg.draggable = false;
            slideImg.loading = 'lazy';
            slideDiv.appendChild(slideImg);
            zdjeciaDiv.appendChild(slideDiv);
            slideDiv.addEventListener('click', () => {
                openDialogWithHistory('dialogee');
                slideshow.show(i + 1);
            });

            const thumbDiv = document.createElement('div');
            thumbDiv.classList.add('column', 'removable');
            const thumbImg = document.createElement('img');
            thumbImg.src = src;
            thumbImg.classList.add('demo', 'cursor', 'slide' + i, 'removable');
            thumbImg.draggable = false;
            thumbImg.loading = 'lazy';
            thumbImg.addEventListener('click', () => slideshow.show(i + 1));
            thumbDiv.appendChild(thumbImg);
            rowDiv.appendChild(thumbDiv);
        });
    }

    /**
     * Wczytuje z wyprzedzeniem zdjęcia planety (i karty parametrów).
     * @param {string} bodyId
     * @returns {void}
     */
    function preload(bodyId) {
        imagePreloader.preload(paths.cardTextures);
        imagePreloader.preload(planetImageUrls(bodyInfo[bodyId].images, paths.images));
    }

    /**
     * Dopasowuje rozmiar tekstu parametrów do szerokości kafelków.
     * @returns {void}
     */
    function fit() {
        for (const id of FITTED_INFO_IDS) {
            const element = el(id);
            const pill = element.closest('#podZdjeciem > div');
            if (pill) fitTextToWidth(element, pill, scaledHud().fit);
        }
    }

    /**
     * Pokazuje panel informacji.
     * @returns {void}
     */
    function show() {
        for (const id of INFO_PANEL_IDS) el(id).style.display = 'block';
    }

    /**
     * Chowa panel informacji.
     * @returns {void}
     */
    function hide() {
        for (const id of INFO_PANEL_IDS) el(id).style.display = 'none';
    }

    return {
        update,
        preload,
        fit,
        show,
        hide,
        textElements: [el('podZdjeciem'), el('inspekcjaDane')],
    };
}
