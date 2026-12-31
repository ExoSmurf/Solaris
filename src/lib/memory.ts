/**
 * Reads text that the browser remembers between visits. Gives null when there is none, or when the browser does not allow it.
 */
export function recall(key: string) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/**
 * Remembers the text for the next visit. A browser that is full or does not allow it simply forgets.
 */
export function memorize(key: string, text: string) {
    try {
        localStorage.setItem(key, text);
    } catch {
        return;
    }
}
