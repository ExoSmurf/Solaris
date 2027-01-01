/**
 * Nothing on the page can be dragged: pictures and links are not files to take.
 */
export function blockDragging() {
    document.addEventListener('dragstart', (event) => event.preventDefault());
}
