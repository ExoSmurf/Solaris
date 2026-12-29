import { viewer } from '../config/settings.ts';

/** Zoom of an image and its shift from the middle of the box, in pixels. */
export interface View {
    zoom: number;
    x: number;
    y: number;
}

interface Box {
    width: number;
    height: number;
}

export const WHOLE_IMAGE: View = { zoom: 1, x: 0, y: 0 };

const ALMOST_WHOLE = 1.02;

/**
 * Limits the shift, so the edge of the image never enters the box.
 */
export function clampView({ zoom, x, y }: View, { width, height }: Box): View {
    const limitX = (width * (zoom - 1)) / 2;
    const limitY = (height * (zoom - 1)) / 2;
    return { zoom, x: Math.min(limitX, Math.max(-limitX, x)), y: Math.min(limitY, Math.max(-limitY, y)) };
}

/**
 * Zooms by a factor and keeps the point under the cursor in place.
 * @param cursor - position of the cursor from the middle of the box
 */
export function zoomView(view: View, factor: number, cursor: { x: number; y: number }, box: Box): View {
    const next = Math.min(viewer.maxZoom, Math.max(1, view.zoom * factor));
    const zoom = next < ALMOST_WHOLE ? 1 : next;
    const change = zoom / view.zoom;
    return clampView({ zoom, x: cursor.x - (cursor.x - view.x) * change, y: cursor.y - (cursor.y - view.y) * change }, box);
}

/**
 * Part of the image visible in the box, in percent. It is the frame on the small map.
 */
export function visiblePart({ zoom, x, y }: View, { width, height }: Box) {
    const size = 100 / zoom;
    return { left: 50 - size / 2 - (x / width) * size, top: 50 - size / 2 - (y / height) * size, size };
}
