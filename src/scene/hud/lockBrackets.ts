import { easeOutCubic, jitterNoise } from '../math.ts';
import type { Frame, Point } from '../math.ts';
import type { CameraMode } from '../camera/cameraRig.ts';

interface Position extends Point {
    z: number;
}

export interface BracketsState {
    visibility: 'selected' | 'searching' | 'closing' | 'locked' | 'fading' | 'hidden';
    closing: number;
}

interface Parts {
    coordinates: HTMLElement;
    delta: HTMLElement;
    progress: HTMLElement;
}

interface Readout {
    coordinates: string;
    delta: string;
    progress: number;
}

const COORDINATE_DECIMALS = 1;
const DELTA_DECIMALS = 2;

/**
 * Formatuje pozycję jako "[x, y, z]".
 * @param position - pozycja planety w świecie
 * @returns np. "[3.0, 0.0, -1.2]"
 */
export function formatCoordinates({ x, y, z }: Position) {
    const format = (value: number) => {
        const text = value.toFixed(COORDINATE_DECIMALS);
        return text === `-${(0).toFixed(COORDINATE_DECIMALS)}` ? (0).toFixed(COORDINATE_DECIMALS) : text;
    };
    return `[${format(x)}, ${format(y)}, ${format(z)}]`;
}

/**
 * Wybiera stan klamer na podstawie trybu kamery.
 * W trakcie lotu z focusu na focus klamry "szukają": zacieśniają się tylko do `searchClosing`.
 * Namierzanie kontynuuje od tego miejsca do pełnego zamknięcia, więc między fazami nie ma skoku.
 * @param mode - tryb kamery z cameraRig
 * @param phaseProgress - postęp bieżącej fazy kamery 0..1
 * @param refocusing - czy trwa lot zakończony automatycznym przybliżeniem (cameraRig.refocusing)
 * @param searchClosing - jak bardzo klamry zacieśniają się w trakcie szukania, 0..1
 * @returns
 *   selected: spokojna ramka wokół wybranej planety; searching: szukanie w dużym obszarze; closing: namierzanie; locked: cel namierzony; fading: znikają; hidden: ukryte
 */
export function lockBracketsState(
    mode: CameraMode,
    phaseProgress: number,
    refocusing: boolean,
    searchClosing: number,
): BracketsState {
    if (mode === 'travel' && refocusing) {
        return { visibility: 'searching', closing: searchClosing * easeOutCubic(phaseProgress) };
    }
    if (mode === 'focusLock') {
        return { visibility: 'closing', closing: searchClosing + (1 - searchClosing) * phaseProgress };
    }
    if (mode === 'follow') return { visibility: 'selected', closing: 1 };
    if (mode === 'focusHold') return { visibility: 'locked', closing: 1 };
    if (mode === 'focusZoom') return { visibility: 'fading', closing: 1 };
    return { visibility: 'hidden', closing: 0 };
}

/**
 * Fałszywe współrzędne w trakcie szukania: punkt z szukanego obszaru wokół planety, zmieniany co tick.
 * @param position - prawdziwa pozycja planety
 * @param spread - promień szukanego obszaru w jednostkach świata
 * @param tick - numer kroku (zmienia się kilka razy na sekundę); ten sam tick daje ten sam punkt
 * @returns punkt w odległości najwyżej `spread` na każdej osi
 */
export function searchCoordinates(position: Position, spread: number, tick: number): Position {
    return {
        x: position.x + spread * jitterNoise(tick * 3 + 1),
        y: position.y + spread * jitterNoise(tick * 3 + 2),
        z: position.z + spread * jitterNoise(tick * 3 + 3),
    };
}

/**
 * Promień obszaru objętego klamrami, przeliczony z pikseli na jednostki świata przy odległości planety.
 * @param frameSize - bok kwadratu klamer w pikselach
 * @param worldRadius - promień planety w jednostkach świata
 * @param pixelRadius - promień planety na ekranie w pikselach
 * @returns promień obszaru w jednostkach świata (0, gdy planeta nie ma rozmiaru na ekranie)
 */
export function searchSpread(frameSize: number, worldRadius: number, pixelRadius: number) {
    if (!(pixelRadius > 0)) return 0;
    return (frameSize / 2) * (worldRadius / pixelRadius);
}

/**
 * Prędkość przesunięcia planety między dwiema klatkami.
 * @param previous - pozycja w poprzedniej klatce
 * @param current - pozycja w tej klatce
 * @param dt - czas między klatkami w sekundach
 * @returns jednostki świata na sekundę (0, gdy dt nie jest dodatnie)
 */
export function movementSpeed(previous: Position, current: Position, dt: number) {
    if (!(dt > 0)) return 0;
    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    const dz = current.z - previous.z;
    return Math.hypot(dx, dy, dz) / dt;
}

/**
 * Wygładza wartość, żeby liczba na ekranie nie skakała co klatkę (średnia krocząca wykładnicza).
 * @param previous - poprzednia wygładzona wartość
 * @param next - nowa surowa wartość
 * @param smoothing - 0..1; im bliżej 1, tym wolniej reaguje
 * @returns nowa wygładzona wartość
 */
export function smoothValue(previous: number, next: number, smoothing: number) {
    return previous * smoothing + next * (1 - smoothing);
}

/**
 * Formatuje prędkość jako "Δ 0.42 u/s".
 * @param speed - jednostki świata na sekundę
 */
export function formatDelta(speed: number) {
    return `Δ ${speed.toFixed(DELTA_DECIMALS)} u/s`;
}

/**
 * Podpina klamry do elementu DOM: kontener z czterema rogami, współrzędnymi w prawym górnym rogu
 * oraz prędkością i paskiem postępu w lewym dolnym rogu. Zmienia DOM tylko przy zmianie.
 * @param element - kontener klamer (np. #lockBrackets)
 * @param parts
 *   coordinates: etykieta współrzędnych; delta: etykieta prędkości; progress: wypełnienie paska postępu
 */
export function createLockBrackets(element: HTMLElement, parts: Parts) {
    const last: Record<string, string | null> = { visibility: null, transform: null, size: null, coordinates: null, delta: null, progress: null };

    function write(key: string, value: string, apply: (value: string) => void) {
        if (value === last[key]) return;
        apply(value);
        last[key] = value;
    }

    return {
        /**
         * Wyświetla klamry w danym stanie i ramce razem z odczytami.
         * @param state - wynik lockBracketsState()
         * @param frame - wynik bracketFrame() albo null, gdy planeta jest poza kadrem
         * @param readout - teksty i postęp namierzania 0..1
         */
        show(state: BracketsState, frame: Frame | null, readout: Readout) {
            const visibility = frame ? state.visibility : 'hidden';
            write('visibility', visibility, (v) => { element.dataset.state = v; });
            if (!frame || visibility === 'hidden') return;

            write('coordinates', readout.coordinates, (v) => { parts.coordinates.textContent = v; });
            write('delta', readout.delta, (v) => { parts.delta.textContent = v; });
            const progress = Math.min(Math.max(readout.progress, 0), 1).toFixed(3);
            write('progress', progress, (v) => { parts.progress.style.transform = `scaleX(${v})`; });

            write('transform', `translate(${frame.x.toFixed(1)}px, ${frame.y.toFixed(1)}px)`, (v) => { element.style.transform = v; });
            write('size', `${frame.size.toFixed(1)}px`, (v) => {
                element.style.width = v;
                element.style.height = v;
            });
        },
    };
}
