import type { HtmlTagDescriptor, IndexHtmlTransformContext, Plugin } from 'vite';
import { bodyInfo } from '../src/config/info.ts';
import { siteUrl } from '../src/config/site.ts';
import { solarSystems } from '../src/config/systems.ts';
import { highResUrl } from '../src/lib/images.ts';
import { rendersOf } from '../src/lib/renders.ts';
import { cover } from '../src/ui/mobile/worlds.ts';

const SHARE_IMAGE = 'share.jpg';
const PHONE_PAGE = 'mobile.html';
const RENDERS_MARK = '<!-- renders -->';
/** Phones and tablets leave for the phone page, so they should not load the scene. */
const WIDE_SCREEN = '(min-width: 1000px)';

const renders = Object.keys(bodyInfo).flatMap(rendersOf);

const link = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' });
const meta = (property: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' });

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
 * Head tags that need the full address of the site. The phone page points to the main one as the original.
 */
export function addressTags(url: string, isPhonePage: boolean): HtmlTagDescriptor[] {
    const tags = [
        link({ rel: 'canonical', href: url }),
        meta('og:url', url),
        meta('og:image', new URL(SHARE_IMAGE, url).href),
    ];
    if (isPhonePage) return tags;
    return [
        ...tags,
        link({ rel: 'alternate', media: 'only screen and (max-width: 640px)', href: new URL(PHONE_PAGE, url).href }),
        { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(structuredData(url)), injectTo: 'head' },
    ];
}

/**
 * Sitemap with the only page meant for search results and its renders.
 */
export function sitemap(url: string) {
    const images = renders.map(({ src }) => `<image:image><image:loc>${new URL(highResUrl(src), url).href}</image:loc></image:image>`);
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>${url}</loc>
${images.join('\n')}
</url>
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
 */
function earlyLoading(bundle: IndexHtmlTransformContext['bundle']): HtmlTagDescriptor[] {
    const chunks = Object.values(bundle ?? {}).filter((file) => file.type === 'chunk');
    const app = chunks.find(({ facadeModuleId }) => facadeModuleId?.endsWith('/src/app.tsx'));
    if (!app) return [];
    const scripts = chunks.filter((chunk) => chunk === app || (app.imports.includes(chunk.fileName) && !chunk.isEntry)).map(({ fileName }) => fileName);
    const styles = [...app.viteMetadata?.importedCss ?? []];
    const models = Object.values(solarSystems).flatMap(({ bodies }) => bodies.flatMap(({ model }) => model ?? []));
    return [
        ...scripts.map((file) => link({ rel: 'modulepreload', media: WIDE_SCREEN, crossorigin: '', href: `./${file}` })),
        ...styles.map((file) => link({ rel: 'preload', as: 'style', media: WIDE_SCREEN, crossorigin: '', href: `./${file}` })),
        ...models.map((href) => link({ rel: 'preload', as: 'fetch', media: WIDE_SCREEN, crossorigin: '', fetchpriority: 'low', href })),
    ];
}

/**
 * Vite plugin: search and sharing tags, the list of renders without JavaScript, early loading and the sitemap.
 */
export function seo(): Plugin {
    return {
        name: 'solaris-seo',
        transformIndexHtml(html, { path, bundle }) {
            const isPhonePage = path.endsWith(PHONE_PAGE);
            return {
                html: html.replace(RENDERS_MARK, renderList),
                tags: [
                    ...isPhonePage ? [link({ rel: 'preload', as: 'image', fetchpriority: 'high', href: cover })] : earlyLoading(bundle),
                    ...siteUrl ? addressTags(siteUrl, isPhonePage) : [],
                ],
            };
        },
        generateBundle() {
            if (!siteUrl) {
                this.warn('siteUrl in src/config/site.ts is empty: no canonical link, share image, structured data or sitemap.');
                return;
            }
            this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(siteUrl) });
            this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', siteUrl).href}\n` });
        },
    };
}
