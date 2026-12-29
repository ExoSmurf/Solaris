/**
 * Pozycja `top` strzałki (w pikselach względem kolumny miniatur), przy której jej środek wypada na środku miniatury.
 * @param rowTop - górna krawędź kolumny miniatur na ekranie
 * @param itemTop - górna krawędź wybranej miniatury na ekranie
 * @param itemHeight - wysokość wybranej miniatury
 * @param arrowHeight - wysokość strzałki (bez obrotu)
 * @returns wartość `top` w pikselach
 */
export function arrowTop(rowTop: number, itemTop: number, itemHeight: number, arrowHeight: number) {
    return itemTop + itemHeight / 2 - rowTop - arrowHeight / 2;
}

/**
 * Steruje strzałką wskazującą wybraną miniaturę w podglądzie zdjęć.
 * Pozycję liczy tylko wtedy, gdy kolumna miniatur jest widoczna, i ustawia ją ponownie po załadowaniu każdej miniatury.
 * Pierwsze ustawienie po pokazaniu jest natychmiastowe, kolejne przejścia są animowane (przez transition z CSS).
 * @param arrow - strzałka (#arrowSelectArrow)
 * @param row - kolumna miniatur (#row)
 * @param itemSelector - selektor miniatur w kolumnie (np. ".column.removable")
 */
export function createSlideArrow(arrow: HTMLElement, row: HTMLElement, itemSelector: string) {
    let index: number | null = null;
    let placed = false;

    function isVisible() {
        return row.getClientRects().length > 0;
    }

    function place(animate: boolean) {
        if (index === null || !isVisible()) return;
        const item = row.querySelectorAll(itemSelector)[index];
        if (!item) return;

        arrow.style.display = 'block';
        if (!animate) arrow.style.transition = 'none';

        const rowRect = row.getBoundingClientRect();
        const itemRect = item.getBoundingClientRect();
        arrow.style.top = `${arrowTop(rowRect.top, itemRect.top, itemRect.height, arrow.offsetHeight)}px`;

        if (!animate) {
            void arrow.offsetHeight;
            arrow.style.transition = '';
        }
        placed = true;
    }

    const replace = () => place(false);
    row.addEventListener('load', replace, true);
    window.addEventListener('resize', replace);

    return {
        /**
         * Pokazuje strzałkę przy miniaturze o danym indeksie. Animuje tylko, gdy strzałka już stała na miejscu.
         * @param itemIndex - indeks miniatury (od 0)
         */
        show(itemIndex: number) {
            const animate = placed && isVisible() && arrow.style.display !== 'none';
            index = itemIndex;
            if (!isVisible()) placed = false;
            place(animate);
        },

        /**
         * Ukrywa strzałkę; następne pokazanie ustawi ją od razu, bez animacji.
         */
        hide() {
            index = null;
            placed = false;
            arrow.style.display = 'none';
        },

        /**
         * Odpina listenery.
         */
        dispose() {
            row.removeEventListener('load', replace, true);
            window.removeEventListener('resize', replace);
        },
    };
}
