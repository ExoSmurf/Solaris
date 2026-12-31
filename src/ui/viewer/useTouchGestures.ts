import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { viewer } from '../../config/settings.ts';
import { clampView, WHOLE_IMAGE, zoomView } from '../../lib/zoomPan.ts';
import type { Frame, View } from '../../lib/zoomPan.ts';

interface Point {
    x: number;
    y: number;
}

/**
 * Point between the fingers and the distance between them. One finger has no distance.
 */
function gripOf([first, second = first]: Point[]) {
    return {
        x: (first.x + second.x) / 2,
        y: (first.y + second.y) / 2,
        spread: Math.hypot(first.x - second.x, first.y - second.y),
    };
}

/**
 * Touch control of a zoomed image: one finger moves it, two fingers zoom it, and a swipe over the whole image changes it.
 * The whole image follows the finger to the side and goes back after the release.
 * Every move is counted from the start of the gesture, so slow moves add up.
 * @param measure - gives the current frame of the image
 * @param onView - gets the new view, and true when the image should ease into it
 * @param onSwipe - gets 1 after a swipe to the left (next) and -1 after a swipe to the right (previous)
 */
export function useTouchGestures(view: View, measure: () => Frame, onView: (view: View, isEased?: boolean) => void, onSwipe: (step: number) => void) {
    const fingers = useRef(new Map<number, Point>());
    const start = useRef({ grip: { x: 0, y: 0, spread: 0 }, view });
    const usedTwoFingers = useRef(false);

    function restart() {
        if (fingers.current.size > 0) start.current = { grip: gripOf([...fingers.current.values()]), view };
    }

    function onTouchStart(event: PointerEvent) {
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        usedTwoFingers.current = fingers.current.size > 1;
        restart();
    }

    function onTouchMove(event: PointerEvent) {
        if (!fingers.current.has(event.pointerId)) return;
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const { grip: from, view: startView } = start.current;
        const to = gripOf([...fingers.current.values()]);
        if (startView.zoom === 1 && !usedTwoFingers.current) {
            onView({ ...WHOLE_IMAGE, x: to.x - from.x });
            return;
        }
        const frame = measure();
        const stage = event.currentTarget.getBoundingClientRect();
        const middle = { x: from.x - stage.left + frame.left, y: from.y - stage.top + frame.top };
        const zoomed = zoomView(startView, from.spread > 0 ? to.spread / from.spread : 1, middle, frame);
        onView(clampView({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y }, frame));
    }

    function onTouchEnd(event: PointerEvent) {
        if (!fingers.current.delete(event.pointerId)) return;
        const { grip } = start.current;
        const x = event.clientX - grip.x;
        const y = event.clientY - grip.y;
        const isSwipe = event.type === 'pointerup' && !usedTwoFingers.current && view.zoom === 1
            && Math.abs(x) >= viewer.minSwipe && Math.abs(x) > Math.abs(y);
        restart();
        if (view.zoom === 1) onView(WHOLE_IMAGE, true);
        if (isSwipe) onSwipe(x < 0 ? 1 : -1);
    }

    return { onTouchStart, onTouchMove, onTouchEnd };
}
