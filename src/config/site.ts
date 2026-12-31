/**
 * Address of the published site, with a slash at the end, like `https://example.com/`.
 * The build puts it in the canonical link, the share image, the structured data and the sitemap.
 * While it is empty, the build leaves them out.
 */
export const siteUrl: string = 'https://exo-terrain.xyz/';

/**
 * Title of the page at a place, like `Earth`. Without a name it is the title of the main page.
 */
export const pageTitle = (name?: string) => `${name ? `${name} - Minecraft terrain by Exo` : 'Exo - Minecraft terrain and render artist'} | Solaris`;
