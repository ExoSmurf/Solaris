import * as THREE from 'three';

export interface Point {
    x: number;
    y: number;
}

export interface Frame extends Point {
    size: number;
}

interface FrameConfig {
    padding: number;
    minSize: number;
    startScale: number;
}

/**
 * Krzywa wygładzająca ruch: wolny start, szybki środek, wolny koniec.
 * @param t - postęp ruchu (przycinany do zakresu 0..1)
 * @returns wygładzony postęp w zakresie 0..1
 */
export function easeInOutCubic(t: number) {
    const x = THREE.MathUtils.clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Ease-out: szybki start, miękkie zatrzymanie (klamry "dojeżdżają" do celu).
 * @param t - postęp 0..1 (przycinany)
 * @returns wygładzony postęp 0..1
 */
export function easeOutCubic(t: number) {
    const x = Math.min(Math.max(t, 0), 1);
    return 1 - Math.pow(1 - x, 3);
}

/**
 * Deterministyczna liczba "losowa" dla danego numeru (ten sam numer zawsze daje tę samą wartość).
 * @param n - dowolna liczba całkowita
 * @returns wartość w zakresie -1..1
 */
export function jitterNoise(n: number) {
    const s = Math.sin(n * 12.9898) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
}

/**
 * Random-looking number from 0 to 1, always the same for the same seed.
 */
export function randomFrom(seed: number) {
    return (jitterNoise(seed) + 1) / 2;
}

/**
 * Przybliżony promień planety na ekranie w pikselach.
 * @param worldRadius - promień planety w jednostkach świata
 * @param distance - odległość kamery od środka planety
 * @param fovDegrees - pionowy kąt widzenia kamery w stopniach
 * @param viewportHeight - wysokość obszaru renderowania w pikselach
 * @returns promień w pikselach (0, gdy odległość nie jest dodatnia)
 */
export function screenRadius(worldRadius: number, distance: number, fovDegrees: number, viewportHeight: number) {
    if (!(distance > 0)) return 0;
    const halfHeight = Math.tan((fovDegrees * Math.PI) / 360) * distance;
    return (worldRadius / halfHeight) * (viewportHeight / 2);
}

/**
 * Liczy kwadrat, w którego rogach są klamry: od rozmiaru ekranu (closing = 0) do szerokości planety (closing = 1).
 * @param center - środek planety na ekranie w pikselach
 * @param radius - promień planety na ekranie w pikselach
 * @param viewport - rozmiar obszaru renderowania
 * @param closing - postęp zamykania 0..1
 * @param config - `hud.brackets` z config/settings.ts
 * @returns lewy górny róg i bok kwadratu w pikselach
 */
export function bracketFrame(
    center: Point,
    radius: number,
    viewport: { width: number; height: number },
    closing: number,
    config: FrameConfig,
): Frame {
    const target = Math.max(radius * 2 * config.padding, config.minSize);
    const start = Math.max(viewport.width, viewport.height, target) * config.startScale;
    const size = start + (target - start) * easeOutCubic(closing);
    return { x: center.x - size / 2, y: center.y - size / 2, size };
}

const scratch = new THREE.Vector3();

/**
 * Rzutuje środek ciała na ekran w pikselach.
 * @param position - pozycja w świecie
 * @param worldRadius - promień ciała w jednostkach świata
 * @returns null, gdy poza kadrem
 */
export function projectToScreen(position: THREE.Vector3, worldRadius: number, camera: THREE.PerspectiveCamera) {
    scratch.copy(position).project(camera);
    if (scratch.z < -1 || scratch.z > 1) return null;
    return {
        center: {
            x: ((scratch.x + 1) / 2) * window.innerWidth,
            y: ((1 - scratch.y) / 2) * window.innerHeight,
        },
        radius: screenRadius(worldRadius, camera.position.distanceTo(position), camera.fov, window.innerHeight),
    };
}

/**
 * Ramka wokół ciała na ekranie: rzut środka, promień w pikselach i kwadrat z bracketFrame.
 * @param closing - postęp zamykania ramki 0..1
 * @returns null, gdy ciało jest poza kadrem
 */
export function frameAround(position: THREE.Vector3, worldRadius: number, camera: THREE.PerspectiveCamera, closing: number, config: FrameConfig) {
    const placement = projectToScreen(position, worldRadius, camera);
    if (!placement) return null;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    return { ...placement, frame: bracketFrame(placement.center, placement.radius, viewport, closing, config) };
}
