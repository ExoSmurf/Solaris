import { bodyInfo } from '../src/config/info.ts';

/** How a link to one place of the site looks when somebody shares it. Pictures are in `public/embeds/`. */
export interface Card {
    /** Address without the slash. The main page has an empty one. */
    path: string;
    title: string;
    description: string;
    /** Name of the still picture, 1200 x 630. */
    image: string;
    /** Name of the moving picture. Only Discord shows it. */
    animation?: string;
    /** Whether the place has its own renders, so search engines should list it. */
    hasRenders?: boolean;
    /** Color of the strip on the side of the card on Discord. */
    color: string;
    /** Text on the button that leads to the place. */
    action: string;
    /** Whether the card also has a button that leads to a commission. */
    hasCommission: boolean;
}

const HOME_COLOR = '#ff8a1e';

const mapped = {
    earth: { description: 'Islands, forests and mountains.', color: '#2b6d9e' },
    venus: { description: 'Mesas and salt flats.', color: '#2f8f86' },
    pluto: { description: 'A canyon of snow and blue ice.', color: '#a8452f' },
    pyrox: { description: 'Lava lakes and volcanoes.', color: '#e8480c' },
};

const unexplored = {
    saturn: { description: 'The surface keeps breaking apart.', color: '#b98a4e' },
    mirethul: { description: 'Lost in the fog.', color: '#5f7a68' },
    aerolith: { description: 'Its islands drift apart and return.', color: '#3f86d8' },
    skarnis: { description: 'Mountains rise where satellites look.', color: '#5a5fc0' },
    neptune: { description: 'Too far away to see clearly.', color: '#7d9db5' },
};

const planet = (id: string) => ({ path: id, title: bodyInfo[id].name, image: id, action: `Fly to ${bodyInfo[id].name}`, hasCommission: true });

export const homeCard: Card = {
    path: '',
    title: 'Exo - Minecraft terrain and render artist',
    description: 'Every planet is a world. Fly there, look through the renders and commission your own.',
    image: 'home',
    animation: 'home',
    color: HOME_COLOR,
    action: 'Fly in',
    hasCommission: true,
};

/** Cards of all places that have their own address, without the main page. */
export const placeCards: Card[] = [
    ...Object.entries(mapped).map(([id, { description, color }]) => ({
        ...planet(id), description: `${description} Minecraft terrain by Exo.`, color, animation: id, hasRenders: true,
    })),
    ...Object.entries(unexplored).map(([id, { description, color }]) => ({
        ...planet(id), description: `${description} An unexplored world.`, color,
    })),
    {
        ...homeCard,
        path: 'blackhole',
        title: 'Black hole',
        description: 'The second system of worlds circles around it. Minecraft terrain by Exo.',
        action: 'Fly to the black hole',
    },
    {
        ...homeCard,
        path: 'gallery',
        title: 'Gallery',
        description: 'All renders, planet by planet. Minecraft terrain by Exo.',
        action: 'Open the gallery',
    },
    {
        path: 'commission',
        title: 'Commission a world',
        description: 'Say what you need: the size, the terrain, the version and the deadline.',
        image: 'commission',
        color: '#a259ff',
        action: 'Start a commission',
        hasCommission: false,
    },
    {
        path: 'reviews',
        title: 'Reviews',
        description: 'What clients say, one star for each review.',
        image: 'reviews',
        animation: 'reviews',
        color: '#c79bff',
        action: 'Read the reviews',
        hasCommission: false,
    },
];

/**
 * The card for Discord: a picture that moves, a description and buttons. Discord reads at most 3000 bytes of it.
 */
export function discordCard({ path, title, description, image, animation, color, action, hasCommission }: Card, url: string) {
    const picture = new URL(animation ? `embeds/${animation}.gif` : `embeds/${image}.jpg`, url).href;
    const button = (label: string, place: string) => ({ type: 2, style: 5, label, url: new URL(place, url).href });
    return {
        component: {
            type: 17,
            accent_color: parseInt(color.slice(1), 16),
            components: [
                { type: 12, items: [{ media: { url: picture }, description: title }] },
                { type: 10, content: description },
                { type: 1, components: [button(action, path), ...hasCommission ? [button('Commission a world', 'commission')] : []] },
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
    const picture = new URL(`embeds/${image}.jpg`, url).href;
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
        `<meta property="og:image:alt" content="${title}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:image" content="${picture}">`,
        `<script id="discord:component-embed" type="application/json">${JSON.stringify(discordCard(card, url)).replaceAll('<', '\\u003c')}</script>`,
    ].join('\n\t');
}
