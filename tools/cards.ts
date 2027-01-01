import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { bodyInfo } from '../src/config/info.ts';
import { rendersOf } from '../src/lib/renders.ts';

/** How a link to one place of the site looks when somebody shares it. Pictures are in `public/embeds/`. */
export interface Card {
    /** Address without the slash. The main page has an empty one. */
    path: string;
    title: string;
    description: string;
    /** Name of the still picture, 1200 x 630. */
    image: string;
    /** File that only Discord shows: a small picture next to the text, or a big one above it.
     * The title is written next to a small one, and under a big one only with `hasTitle`, because most have it in the picture. */
    discord: { file: string; isSmall: boolean; hasTitle?: boolean };
    /** Whether the place shows its own renders, so search engines should list it. */
    hasRenders?: boolean;
    /** Color of the strip on the side of the card on Discord. */
    color: string;
    /** Text on the button that leads to the place. */
    action: string;
    /** The other button and where it leads. */
    second?: { label: string; path: string };
}

const toCommission = { label: 'Commission a world', path: 'commission' };

const HOME_COLOR = '#ff8a1e';

const mapped = {
    earth: {
        description: 'Tropical islands, dense forests and rivers between grey mountains. Somewhere on it there is also a whole crystal world closed in a block of glass.',
        color: '#2b6d9e',
    },
    venus: {
        description: 'Striped orange mesas rise above cracked salt flats and long canyons. Green groves hide below the cliffs, close to the water.',
        color: '#2f8f86',
    },
    pluto: {
        description: 'A frozen world at the edge of the system. A snowy canyon cuts through its grey rock, with blue ice at the bottom.',
        color: '#a8452f',
    },
    pyrox: {
        description: 'Lava runs down the volcanoes and fills the craters between black rocks. Not the best place to land, but a good one to look at.',
        color: '#e8480c',
    },
};

const unexplored = {
    saturn: { description: 'Nobody has mapped it yet, because the surface keeps breaking apart. Satellites circle between the rings and try again.', color: '#b98a4e' },
    mirethul: { description: 'A swamp world lost in the fog. Satellites are still looking for the ground under it.', color: '#5f7a68' },
    aerolith: { description: 'Its islands drift apart and come back, never in the same shape twice. This world has not decided yet what it wants to be.', color: '#3f86d8' },
    skarnis: { description: 'Mountains rise block by block wherever the satellites look. The rest of the planet still waits to be built.', color: '#5a5fc0' },
    neptune: { description: 'A distant world of ice, too far away to see clearly. Satellites send back only pieces of the picture.', color: '#7d9db5' },
};

const planet = (id: string) => ({ path: id, title: bodyInfo[id].name, image: id, action: `Fly to ${bodyInfo[id].name}`, second: toCommission });

export const homeCard: Card = {
    path: '',
    title: 'Exo - Minecraft terrain and render artist',
    description: 'Every planet is a world. Fly there, look through the renders and commission your own.',
    image: 'home',
    discord: { file: 'home.gif', isSmall: false },
    color: HOME_COLOR,
    action: 'Fly in',
    second: toCommission,
};

/** Cards of all places that have their own address, without the main page. */
export const placeCards: Card[] = [
    ...Object.entries(mapped).map(([id, { description, color }]) => ({
        ...planet(id), description, color, discord: { file: `${id}-small.gif`, isSmall: true }, hasRenders: true,
    })),
    ...Object.entries(unexplored).map(([id, { description, color }]) => ({
        ...planet(id), description, color, discord: { file: `${id}-small.png`, isSmall: true },
    })),
    {
        ...planet('earth'),
        path: 'iss',
        title: 'International Space Station',
        description: 'It circles around the block Earth and sends real photos: the last three that NASA took from the orbit.',
        color: mapped.earth.color,
        discord: { file: 'earth-small.gif', isSmall: true },
        action: 'Fly to the station',
    },
    {
        ...homeCard,
        path: 'blackhole',
        title: 'Black hole',
        description: 'The second system of worlds circles around it. Pyrox is already mapped, the others still wait for the satellites.',
        discord: { file: 'home-small.gif', isSmall: true },
        action: 'Fly to the black hole',
    },
    {
        ...homeCard,
        path: 'gallery',
        title: 'Gallery',
        description: 'All renders in one place, planet by planet. Open one in full size, or fly to the world it comes from.',
        discord: { file: 'home-small.gif', isSmall: true },
        action: 'Open the gallery',
    },
    {
        path: 'commission',
        title: 'Commission a world',
        description: 'Say what you need: the size, the terrain, the version and the deadline. Hard to describe? Cook a rough version of your world in the terrain kitchen.',
        image: 'commission',
        discord: { file: 'commission-small.gif', isSmall: true },
        color: '#a259ff',
        action: 'Start a commission',
        second: { label: 'Try the terrain kitchen', path: 'commission?kitchen' },
    },
    {
        path: 'reviews',
        title: 'Reviews',
        description: 'Real reviews from people who worked with me. Each star is one of them.',
        image: 'reviews',
        discord: { file: 'reviews.gif', isSmall: false },
        color: '#c79bff',
        action: 'Read the reviews',
    },
];

/**
 * Name of a render as text: `earth/tropical-archipelago` is `Tropical archipelago, Earth`.
 */
function renderTitle(address: string, planetName: string) {
    const words = address.split('/')[1].replaceAll('-', ' ');
    return `${words[0].toUpperCase()}${words.slice(1)}, ${planetName}`;
}

/** Cards of single renders, under the address of their planet: `/earth/tropical-archipelago`. */
export const renderCards: Card[] = Object.entries(mapped).flatMap(([id, { color }]) => (
    rendersOf(id).map(({ address, planet: planetName, description }) => ({
        path: address,
        title: renderTitle(address, planetName),
        description,
        image: `renders/${address}`,
        discord: { file: `renders/${address}.jpg`, isSmall: false, hasTitle: true },
        hasRenders: true,
        color,
        action: 'Open the render',
        second: toCommission,
    }))
));

/**
 * Address of a picture. It ends with a mark of the content, because Discord and others keep old pictures:
 * a changed one has to have a new address.
 */
export function pictureUrl(file: string, url: string) {
    const content = readFileSync(new URL(`../public/embeds/${file}`, import.meta.url));
    const mark = createHash('sha256').update(content).digest('hex').slice(0, 8);
    return new URL(`embeds/${file}?v=${mark}`, url).href;
}

/**
 * The card for Discord: a picture that moves, a description and buttons. Discord reads at most 3000 bytes of it.
 * It stretches a big picture to the whole card, so most places have a small one, with the title as text.
 */
export function discordCard({ path, title, description, discord, color, action, second }: Card, url: string) {
    const media = { url: pictureUrl(discord.file, url) };
    const text = { type: 10, content: discord.isSmall || discord.hasTitle ? `## ${title}\n${description}` : description };
    const content = discord.isSmall
        ? [{ type: 9, components: [text], accessory: { type: 11, media } }]
        : [{ type: 12, items: [{ media }] }, text];
    const button = (label: string, place: string) => ({ type: 2, style: 5, label, url: new URL(place, url).href });
    return {
        component: {
            type: 17,
            accent_color: parseInt(color.slice(1), 16),
            components: [
                ...content,
                { type: 1, components: [button(action, path), ...second ? [button(second.label, second.path)] : []] },
            ],
        },
    };
}

/**
 * Head tags of a page with this card, as HTML: the title, the description and what other sites show for a link.
 */
export function cardTags(card: Card, url: string) {
    const { path, title, description, image, hasRenders } = card;
    const isHome = path === '';
    const address = new URL(path, url).href;
    const picture = pictureUrl(`${image}.jpg`, url);
    return [
        `<title>${isHome ? title : `${title} - Minecraft terrain by Exo`} | Solaris</title>`,
        `<meta name="description" content="${description}">`,
        `<link rel="canonical" href="${hasRenders ? address : url}">`,
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Solaris">',
        `<meta property="og:url" content="${address}">`,
        `<meta property="og:title" content="${title}">`,
        `<meta property="og:description" content="${description}">`,
        `<meta property="og:image" content="${picture}">`,
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:image" content="${picture}">`,
        `<script id="discord:component-embed" type="application/json">${JSON.stringify(discordCard(card, url)).replaceAll('<', '\\u003c')}</script>`,
    ].join('\n\t');
}
