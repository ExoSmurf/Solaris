import { worldWords } from '../src/scene/kitchen/worldCard.ts';
import { cardTags, pictureUrl } from './cards.ts';

const PICTURE = 'commission.jpg';

/**
 * The page for links to cooked worlds. Its card has words in place of the code, the title and the description,
 * and `netlify/edge-functions/world.ts` changes them for every link.
 */
export function worldPage(html: string, url: string) {
    const { code, title, description } = worldWords;
    const tags = cardTags({
        path: `world/${code}`, title, description, image: 'commission', discord: { file: PICTURE, isSmall: false, hasTitle: true },
        color: '#a259ff', action: 'Open in 3D', second: { label: 'Cook your own', path: 'commission?kitchen' },
    }, url).replaceAll(pictureUrl(PICTURE, url), new URL(`world/${code}/picture.png`, url).href);
    return html.replace(/<!-- card -->[^]*<!-- \/card -->/, () => `<!-- card -->\n\t${tags}\n\t<meta name="robots" content="noindex">\n\t<!-- /card -->`);
}
