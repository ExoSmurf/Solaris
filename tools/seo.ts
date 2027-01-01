import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import { bodyInfo } from '../src/config/info.ts';
import { siteUrl } from '../src/config/site.ts';
import { spacecraftModel } from '../src/config/surveys.ts';
import { solarSystems } from '../src/config/systems.ts';
import { highResUrl } from '../src/lib/images.ts';
import { rendersOf } from '../src/lib/renders.ts';
import { cover } from '../src/ui/mobile/worlds.ts';
import { cardTags, homeCard, placeCards, renderCards } from './cards.ts';
import type { Card } from './cards.ts';
import { worldPage } from './worldPage.ts';

const PHONE_PAGE = 'mobile.html';
const MAIN_PAGE = 'index.html';
const CARD_MARKS = ['<!-- card -->', '<!-- /card -->'];
/** Netlify shows it at addresses that lead nowhere. */
const NOT_FOUND_PAGE = '404.html';
const RENDERS_MARK = '<!-- renders -->';
/** Phones and tablets leave for the phone page, so they should not load the scene. */
const WIDE_SCREEN = '(min-width: 1000px)';

const pageCards = [...placeCards, ...renderCards];
const renders = Object.keys(bodyInfo).flatMap(rendersOf);

const link = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' });

/**
 * Structured data: the site, its author and all renders.
 */
export function structuredData(url: string) {
    const author = { '@id': `${url}#exo` };
    return {
        '@context': 'https://schema.org',
        '@graph': [
            { '@type': 'Person', ...author, name: 'Exo', jobTitle: 'Minecraft terrain and render artist', url },
            { '@type': 'WebSite', '@id': `${url}#site`, name: 'Solaris', url, inLanguage: 'en', author },
            {
                '@type': 'ImageGallery',
                '@id': `${url}#gallery`,
                name: 'Minecraft terrain and renders by Exo',
                url,
                creator: author,
                image: renders.map(({ src, description }) => ({
                    '@type': 'ImageObject',
                    contentUrl: new URL(highResUrl(src), url).href,
                    thumbnailUrl: new URL(src, url).href,
                    caption: description,
                    creator: author,
                })),
            },
        ],
    };
}

/**
 * Puts the tags of a card into the marked part of the page. The main pages also get what only they have.
 */
export function withCard(html: string, card: Card, url: string, extra = '') {
    const [start, end] = CARD_MARKS;
    return html.replace(new RegExp(`${start}[^]*${end}`), () => `${start}\n\t${cardTags(card, url)}${extra}\n\t${end}`);
}

/**
 * Sitemap with the pages meant for search results: the main one with all renders, planets that have renders, and single renders.
 */
export function sitemap(url: string) {
    const images = renders.map(({ src }) => `<image:image><image:loc>${new URL(highResUrl(src), url).href}</image:loc></image:image>`);
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>${url}</loc>
${images.join('\n')}
</url>
${pageCards.filter(({ hasRenders }) => hasRenders).map(({ path }) => `<url><loc>${new URL(path, url).href}</loc></url>`).join('\n')}
</urlset>
`;
}

/**
 * List of all renders for visitors and crawlers without JavaScript.
 */
export function renderList() {
    const items = renders.map(({ src, description }) => (
        `<li><a href="${highResUrl(src)}"><img src="${src}" alt="${description}" loading="lazy"></a></li>`
    ));
    return `<ul>${items.join('')}</ul>`;
}

/**
 * Starts loading the scene code and the planet models together with the page, not one after another.
 * There is no bundle on the development server.
 */
function earlyLoading(bundle: IndexHtmlTransformContext['bundle']): HtmlTagDescriptor[] {
    if (!bundle) return [];
    const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
    const app = chunks.find(({ moduleIds }) => moduleIds.some((id) => id.endsWith('/src/app.tsx')));
    if (!app) throw new Error('No file with src/app.tsx in the build, so nothing could be loaded early.');
    const scripts = chunks.filter((chunk) => chunk === app || (app.imports.includes(chunk.fileName) && !chunk.isEntry)).map(({ fileName }) => fileName);
    const styles = [...app.viteMetadata?.importedCss ?? []];
    const planets = Object.values(solarSystems).flatMap(({ bodies }) => bodies.flatMap(({ model, debris }) => [model, debris?.model].filter((file) => file !== undefined)));
    const models = [...planets, spacecraftModel];
    return [
        ...scripts.map((file) => link({ rel: 'modulepreload', media: WIDE_SCREEN, crossorigin: '', href: `/${file}` })),
        ...styles.map((file) => link({ rel: 'preload', as: 'style', media: WIDE_SCREEN, crossorigin: '', href: `/${file}` })),
        ...models.map((href) => link({ rel: 'preload', as: 'fetch', media: WIDE_SCREEN, crossorigin: '', fetchpriority: 'low', href })),
    ];
}

/**
 * The card of the main page. Search engines also get the address of the phone page and the structured data.
 */
function withHomeCard(html: string, isPhonePage: boolean) {
    if (!siteUrl) return html;
    const forSearch = `
\t<link rel="alternate" media="only screen and (max-width: 640px)" href="${new URL(PHONE_PAGE, siteUrl).href}">
\t<script type="application/ld+json">${JSON.stringify(structuredData(siteUrl))}</script>`;
    return withCard(html, homeCard, siteUrl, isPhonePage ? '' : forSearch);
}

/**
 * Vite plugin: search and sharing tags, a page for every place and render with its own card, the list of renders without JavaScript,
 * early loading and the sitemap.
 */
export function seo(): Plugin {
    return {
        name: 'solaris-seo',
        enforce: 'post',
        transformIndexHtml(html, { path, bundle }) {
            if (path.endsWith(NOT_FOUND_PAGE)) return html;
            const isPhonePage = path.endsWith(PHONE_PAGE);
            return {
                html: withHomeCard(html.replace(RENDERS_MARK, renderList), isPhonePage),
                tags: [
                    ...isPhonePage ? [link({ rel: 'preload', as: 'image', fetchpriority: 'high', href: cover })] : earlyLoading(bundle),
                ],
            };
        },
        generateBundle(_, bundle) {
            const main = bundle[MAIN_PAGE];
            if (main?.type !== 'asset') this.error(`${MAIN_PAGE} is missing, so places like /earth would have no pages.`);
            const html = String(main.source);
            for (const card of pageCards) {
                this.emitFile({ type: 'asset', fileName: `${card.path}.html`, source: siteUrl ? withCard(html, card, siteUrl) : html });
            }
            this.emitFile({ type: 'asset', fileName: 'world.html', source: siteUrl ? worldPage(html, siteUrl) : html });
            if (!siteUrl) {
                this.warn('siteUrl in src/config/site.ts is empty: no canonical link, share image, structured data or sitemap.');
                return;
            }
            this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(siteUrl) });
            this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', siteUrl).href}\n` });
        },
    };
}
