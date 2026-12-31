interface Size {
    width: number;
    height: number;
}

let measured: Size | null = null;

/**
 * Size of the picture of the scene, in CSS pixels. Everything placed over the scene has to count with the same numbers:
 * Safari on an iPad changes `innerHeight` with its toolbar and while the page is zoomed with two fingers.
 */
export function viewportSize(): Size {
    return measured ?? { width: window.innerWidth, height: window.innerHeight };
}

/**
 * Measures the element that holds the picture. While the page is being printed the element is hidden and has no size,
 * so the last one stays.
 */
export function measureViewport(container: HTMLElement) {
    const { clientWidth: width, clientHeight: height } = container;
    if (width && height) measured = { width, height };
    return viewportSize();
}
