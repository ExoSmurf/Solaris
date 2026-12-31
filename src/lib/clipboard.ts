/**
 * Copies the text. Returns whether the browser allowed it.
 */
export async function copyText(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

/**
 * Copies the picture, so it can be pasted on Discord. Returns whether the browser allowed it.
 */
export async function copyPicture(picture: Blob) {
    try {
        await navigator.clipboard.write([new ClipboardItem({ [picture.type]: picture })]);
        return true;
    } catch {
        return false;
    }
}
