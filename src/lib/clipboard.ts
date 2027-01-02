async function copy(copying: () => Promise<void>) {
    try {
        await copying();
        return true;
    } catch {
        return false;
    }
}

/** Copies the text. Returns whether the browser allowed it. */
export async function copyText(text: string) {
    return copy(() => navigator.clipboard.writeText(text));
}

/** Copies the picture, so it can be pasted on Discord. Returns whether the browser allowed it. */
export async function copyPicture(picture: Blob) {
    return copy(() => navigator.clipboard.write([new ClipboardItem({ [picture.type]: picture })]));
}
