import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import { briefTemplate } from '../src/config/commission.ts';
import { bodyInfo } from '../src/config/info.ts';
import { reviewGroups } from '../src/config/reviews.ts';
import { siteUrl } from '../src/config/site.ts';
import { spacecraftModel } from '../src/config/surveys.ts';
import { solarSystems } from '../src/config/systems.ts';
import { highResUrl } from '../src/lib/images.ts';
import { rendersOf } from '../src/lib/renders.ts';
import type { Render } from '../src/lib/renders.ts';
import { cover } from '../src/ui/mobile/worlds.ts';
import { commissionIntro, commissionSteps, kitchenNote } from './agentPages.ts';
import type { TextPart } from './agentPages.ts';
import { cardTags, homeCard, placeCards, renderCards } from './cards.ts';
import type { Card } from './cards.ts';
import { worldPage } from './worldPage.ts';

const PHONE_PAGE = 'mobile.html';
const MAIN_PAGE = 'index.html';
const CARD_MARKS = ['<!-- card -->', '<!-- /card -->'];
/** Netlify shows it at addresses that lead nowhere. */
const NOT_FOUND_PAGE = '404.html';
const NO_SCRIPT_START = '<!-- no-script -->';
const NO_SCRIPT_END = '<!-- /no-script -->';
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

function escapeHtml(text: string) {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

function htmlHref(path: string) {
    return /^https?:/.test(path) ? path : `/${path}`;
}

function partsToHtml(parts: TextPart[]) {
    return parts.map((part) => (
        typeof part === 'string' ? escapeHtml(part) : `<a href="${escapeHtml(htmlHref(part.href))}">${escapeHtml(part.text)}</a>`
    )).join('');
}

/**
 * Renders the items of one planet as pictures that lead to their own pages. Only the first picture loads at once.
 */
function renderItems(list: Render[], seen: { count: number }) {
    return `<ul class="render-list">${list.map((render) => {
        const { title } = renderCards.find(({ path }) => path === render.address)!;
        const loading = seen.count++ > 0 ? ' loading="lazy"' : '';
        const alt = escapeHtml(`${render.description}, ${render.planet}`);
        return `<li><a href="/${render.address}"><img src="${render.src}" alt="${alt}"${loading}></a><p><a href="/${render.address}">${escapeHtml(title)}</a><br>${escapeHtml(render.description)}</p></li>`;
    }).join('')}</ul>`;
}

/**
 * List of all renders for visitors and crawlers without JavaScript, grouped by planet.
 */
export function renderList() {
    const seen = { count: 0 };
    return Object.keys(bodyInfo)
        .filter((id) => rendersOf(id).length > 0)
        .map((id) => `<h3>${escapeHtml(bodyInfo[id].name)}</h3>${renderItems(rendersOf(id), seen)}`)
        .join('');
}

function placeLinks(path: string) {
    const places = [{ path: '', title: 'Home' }, ...placeCards].filter(({ path: target }) => target !== path);
    return `<nav aria-label="Pages"><ul>${places.map(({ path: target, title }) => (
        `<li><a href="${target ? `/${target}` : '/'}">${escapeHtml(title)}</a></li>`
    )).join('')}</ul></nav>`;
}

function placeDirectory(path: string) {
    const places = placeCards.filter(({ path: target }) => target !== path);
    return `<nav aria-label="Pages"><ul class="places">${places.map(({ path: target, title, description }) => (
        `<li><a href="/${target}">${escapeHtml(title)}</a>: ${escapeHtml(description)}</li>`
    )).join('')}</ul></nav>`;
}

function reviewsHtml() {
    return `<h2>Reviews</h2>${reviewGroups.map(({ title, reviews }) => (
        `<h3>${escapeHtml(title)}</h3><ul class="reviews">${reviews.map(({ quote, author, year }) => (
            `<li class="review"><blockquote><p>${escapeHtml(quote)}</p></blockquote><p class="review-author">${escapeHtml(author)}, ${year}</p></li>`
        )).join('')}</ul>`
    )).join('')}`;
}

function commissionHtml() {
    return `<h2>Commission a world</h2>
<p>${escapeHtml(commissionIntro)}</p>
<h3>How to order</h3>
<ol>${commissionSteps.map((step) => `<li>${partsToHtml(step)}</li>`).join('')}</ol>
<h3>Brief</h3>
<pre>${escapeHtml(briefTemplate)}</pre>
<p>${partsToHtml(kitchenNote)}</p>`;
}

function galleryHtml() {
    const card = placeCards.find(({ path }) => path === 'gallery')!;
    return `<h2>${escapeHtml(card.title)}</h2><p>${escapeHtml(card.description)}</p>${renderList()}`;
}

function renderHtml(render: Render) {
    const card = renderCards.find(({ path }) => path === render.address)!;
    const planet = render.address.split('/')[0];
    const alt = escapeHtml(`${render.description}, ${render.planet}`);
    const full = highResUrl(render.src);
    return `<h2>${escapeHtml(card.title)}</h2>
<figure><a href="${full}"><img src="${render.src}" alt="${alt}"></a></figure>
<p><a href="${full}">Full size</a></p>
<p>${escapeHtml(render.description)}</p>
<p><a href="/${planet}">See ${escapeHtml(render.planet)}</a></p>`;
}

function worldHtml(id: string) {
    const { name, text } = bodyInfo[id];
    const list = rendersOf(id);
    const more = list.length > 0
        ? `<h3>Renders</h3>${renderItems(list, { count: 0 })}`
        : '<p>This world is not explored yet.</p>';
    return `<h2>${escapeHtml(name)}</h2><p>${escapeHtml(text!)}</p>${more}`;
}

function homeHtml(isPhonePage: boolean) {
    const intro = `<h2>Explore the solar system</h2>
<p>${escapeHtml(homeCard.description)}</p>
<p>The 3D solar system needs JavaScript. You can still read about every world, look through the renders and commission your own.</p>
<h2>Places</h2>${placeDirectory('')}`;
    return isPhonePage ? `${intro}<h2>Renders</h2>${renderList()}` : intro;
}

function noScriptContent(path: string, isPhonePage: boolean) {
    if (path === '') return homeHtml(isPhonePage);
    if (path === 'reviews') return `${reviewsHtml()}${placeLinks(path)}`;
    if (path === 'commission') return `${commissionHtml()}${placeLinks(path)}`;
    if (path === 'gallery') return `${galleryHtml()}${placeLinks(path)}`;
    const render = renders.find(({ address }) => address === path);
    if (render) return `${renderHtml(render)}${placeLinks(path)}`;
    if (bodyInfo[path]?.text) return `${worldHtml(path)}${placeLinks(path)}`;
    const card = placeCards.find(({ path: target }) => target === path);
    if (card) return `<h2>${escapeHtml(card.title)}</h2><p>${escapeHtml(card.description)}</p>${placeLinks(path)}`;
    return homeHtml(false);
}

/**
 * Replaces the markers in the noscript block with the content of the address, from the configs.
 */
export function withNoScript(html: string, path: string, isPhonePage = false) {
    const pattern = new RegExp(`${NO_SCRIPT_START}[^]*${NO_SCRIPT_END}`);
    if (!pattern.test(html)) return html;
    const content = `${noScriptContent(path, isPhonePage)}\n<p>Not an official Minecraft product.</p>`;
    return html.replace(pattern, () => `${NO_SCRIPT_START}\n${content}\n${NO_SCRIPT_END}`);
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
            const pagePath = isPhonePage || path.endsWith(MAIN_PAGE) || path === '/' ? '' : path.replace(/^\//, '').replace(/\.html$/, '');
            return {
                html: withHomeCard(withNoScript(html, pagePath, isPhonePage), isPhonePage),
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
                const page = siteUrl ? withCard(html, card, siteUrl) : html;
                this.emitFile({ type: 'asset', fileName: `${card.path}.html`, source: withNoScript(page, card.path) });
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
