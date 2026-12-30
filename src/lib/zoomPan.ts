import { viewer } from '../config/settings.ts';

/** Zoom of an image and its shift from the middle of the box, in pixels. */
export interface View {
    zoom: number;
    x: number;
    y: number;
}

/**
 * Size of the whole image before the zoom, and the edges of the stage where a zoomed image is seen, from the middle of the image.
 * The stage is as large as the image, or larger, like the whole screen of a phone.
 */
export interface Frame {
    width: number;
    height: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export const WHOLE_IMAGE: View = { zoom: 1, x: 0, y: 0 };

const ALMOST_WHOLE = 1.02;

const clamp = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value));

/**
 * Measures the frame from the places of the stage and of the whole image on the screen.
 */
export function frameOf(stage: DOMRect, image: DOMRect): Frame {
    const x = image.left + image.width / 2;
    const y = image.top + image.height / 2;
    return {
        width: image.width,
        height: image.height,
        left: stage.left - x,
        right: stage.right - x,
        top: stage.top - y,
        bottom: stage.bottom - y,
    };
}

/** Shift along one axis: an image larger than the stage covers it, a smaller one stays at its place and inside the stage. */
function clampShift(shift: number, size: number, from: number, to: number) {
    const atStart = from + size / 2;
    const atEnd = to - size / 2;
    return size >= to - from ? clamp(shift, atEnd, atStart) : clamp(0, atStart, atEnd);
}

/**
 * Limits the shift, so the edge of a zoomed image never enters the stage.
 */
export function clampView({ zoom, x, y }: View, { width, height, left, right, top, bottom }: Frame): View {
    return { zoom, x: clampShift(x, width * zoom, left, right), y: clampShift(y, height * zoom, top, bottom) };
}

/**
 * The largest zoom. A wide image needs more than the others to fill a tall screen.
 */
export function maxZoomOf({ width, height, left, right, top, bottom }: Frame) {
    return Math.max(viewer.maxZoom, (right - left) / width || 0, (bottom - top) / height || 0);
}

/**
 * Zooms by a factor and keeps the point under the cursor in place.
 * @param cursor - position of the cursor from the middle of the whole image
 */
export function zoomView(view: View, factor: number, cursor: { x: number; y: number }, frame: Frame): View {
    const next = clamp(view.zoom * factor, 1, maxZoomOf(frame));
    const zoom = next < ALMOST_WHOLE ? 1 : next;
    const change = zoom / view.zoom;
    return clampView({ zoom, x: cursor.x - (cursor.x - view.x) * change, y: cursor.y - (cursor.y - view.y) * change }, frame);
}

/** Visible part of one axis, in percent of the image. */
function visibleRange(shift: number, size: number, from: number, to: number) {
    const start = clamp(((from - shift) / size + 0.5) * 100, 0, 100);
    const end = clamp(((to - shift) / size + 0.5) * 100, 0, 100);
    return [start, end - start];
}

/**
 * Part of the image visible on the stage, in percent. It is the frame on the small map.
 */
export function visiblePart({ zoom, x, y }: View, frame: Frame) {
    const [left, width] = visibleRange(x, frame.width * zoom, frame.left, frame.right);
    const [top, height] = visibleRange(y, frame.height * zoom, frame.top, frame.bottom);
    return { left, top, width, height };
}
