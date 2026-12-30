import type { MouseEvent } from 'react';

/**
 * Whether the key belongs to a shortcut of the browser or the system, like Alt + arrow (Back).
 */
export function isShortcut({ altKey, ctrlKey, metaKey }: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>) {
    return altKey || ctrlKey || metaKey;
}

/**
 * Takes the focus off a button clicked with the mouse, so Enter does what the footer says instead of clicking it again.
 * A button pressed from the keyboard keeps the focus: such a click has `detail` equal to 0.
 */
export function releaseFocus({ detail, target }: MouseEvent) {
    if (detail > 0) (target as Element).closest('button')?.blur();
}
