import { describeCode, worldWords } from '../../src/scene/kitchen/worldCard.ts';

interface Context {
    next(): Promise<Response>;
}

/** Discord does not accept longer addresses on buttons. A longer code gets a card without them. */
const LONGEST_BUTTON = 450;
const BUTTONS = /\s*<script id="discord:component-embed"[^]*?<\/script>/;

/**
 * Gives the page of a cooked world its own card: the name of the world, and a warning when the code keeps only a simplified one.
 */
export default async function world(request: Request, context: Context) {
    const page = await context.next();
    const code = new URL(request.url).pathname.split('/')[2] ?? '';
    const { title, description } = describeCode(code) ?? { title: 'A world from the terrain kitchen', description: 'This link is broken, but you can cook your own world.' };
    const html = (await page.text())
        .replace(BUTTONS, (buttons) => (code.length > LONGEST_BUTTON ? '' : buttons))
        .replaceAll(worldWords.title, title)
        .replaceAll(worldWords.description, description)
        .replaceAll(worldWords.code, encodeURIComponent(code));
    const headers = new Headers(page.headers);
    headers.delete('content-length');
    headers.delete('etag');
    return new Response(html, { status: page.status, headers });
}

export const config = { path: '/world/*', excludedPath: '/world/*/picture.png' };
