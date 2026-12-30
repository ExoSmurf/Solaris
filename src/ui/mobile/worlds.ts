import { bodyInfo } from '../../config/info.ts';
import { imageUrl, previewUrl } from '../../lib/images.ts';
import { rendersOf } from '../../lib/renders.ts';
import type { Render } from '../../lib/renders.ts';

/** A planet as the phone page shows it. */
export interface World {
    id: string;
    name: string;
    story: string;
    preview: string;
    renders: Render[];
}

/** Render behind the title of the page. */
export const cover = imageUrl('earth/forest-cliffs-fallen-trunks');

const worlds: World[] = Object.entries(bodyInfo)
    .filter(([, { text }]) => text)
    .map(([id, { name, text }]) => ({
        id,
        name,
        story: text!,
        preview: previewUrl(id),
        renders: rendersOf(id),
    }));

/** Worlds with renders, those with the most renders first. */
export const mappedWorlds = worlds
    .filter(({ renders }) => renders.length > 0)
    .sort((a, b) => b.renders.length - a.renders.length);

/** Worlds that still wait for their first render. */
export const unmappedWorlds = worlds.filter(({ renders }) => renders.length === 0);
