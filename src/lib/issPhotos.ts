import { preloadSmallImages } from './images.ts';

/** One photo taken from the International Space Station, from the public library of NASA. */
export interface IssPhoto {
    id: string;
    title: string;
    text: string;
    /** Day when it was taken, like `Dec 20, 2026`. */
    day: string;
    /** 640 px wide: for the list, and in the frame until the better one loads. */
    small: string;
    /** 1280 px wide, twice the width of the frame. */
    medium: string;
    /** Page of the photo in the library of NASA. */
    page: string;
}

interface Item {
    data: { nasa_id: string; title: string; description?: string; date_created: string }[];
    links?: { href: string }[];
}

const SEARCH = 'https://images-api.nasa.gov/search';
/** NASA writes the date in the text of a photo, like `(Dec. 20, 2026)`, and these are its names of the months. */
const MONTHS = ['Jan', 'Feb', 'March', 'April', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const PHOTOS = 3;
const MONTHS_BACK = 6;

/**
 * Text of a photo without its number, date and author, which stand around it: `iss075e0327418 (Dec. 20, 2026) --- Text. Credit: NASA`.
 */
export function readDescription(description = '') {
    return description.replace(/^[^]*?-{2,}\s*/, '').replace(/\s*(Image |Photo )?Credit:[^]*$/i, '').trim();
}

function readPhoto({ data: [photo], links = [] }: Item): IssPhoto | null {
    const pick = (size: string) => links.find(({ href }) => href.includes(`~${size}.`))?.href.replace('http://', 'https://');
    const small = pick('small') ?? pick('thumb');
    const medium = pick('medium') ?? pick('large') ?? small;
    if (!photo.nasa_id.startsWith('iss') || !small || !medium) return null;
    return {
        id: photo.nasa_id,
        title: photo.title,
        text: readDescription(photo.description),
        day: new Date(photo.date_created).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
        small,
        medium,
        page: `https://images.nasa.gov/details/${photo.nasa_id}`,
    };
}

/**
 * Photos of one month that look down from the orbit, from the newest.
 */
async function photosOf(year: number, month: number) {
    const query = new URLSearchParams({ description: `${MONTHS[month]} ${year} orbited miles above`, media_type: 'image', year_start: String(year), page_size: '100' });
    const response = await fetch(`${SEARCH}?${query}`);
    if (!response.ok) throw new Error(`NASA answered with ${response.status}`);
    const { collection } = await response.json() as { collection: { items: Item[] } };
    return collection.items
        .sort((a, b) => b.data[0].date_created.localeCompare(a.data[0].date_created) || b.data[0].nasa_id.localeCompare(a.data[0].nasa_id))
        .map(readPhoto)
        .filter((photo) => photo !== null);
}

/**
 * The last photos from the station. It asks month by month, because the answer for a whole year is big and not sorted.
 */
export async function loadIssPhotos(today = new Date()) {
    const photos = new Map<string, IssPhoto>();
    for (let back = 0; back < MONTHS_BACK && photos.size < PHOTOS; back++) {
        const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1));
        for (const photo of await photosOf(date.getUTCFullYear(), date.getUTCMonth())) {
            if (!photos.has(photo.id)) photos.set(photo.id, photo);
        }
    }
    return [...photos.values()].slice(0, PHOTOS);
}

let known: Promise<IssPhoto[]> | null = null;

/**
 * The last photos, asked for once per visit, together with their small pictures. After a failure the next call tries again.
 */
export function issPhotos() {
    known ??= loadIssPhotos().then((photos) => {
        if (photos.length === 0) throw new Error('NASA has no photos from the last months');
        preloadSmallImages(photos.map(({ small }) => small));
        return photos;
    }).catch((error) => {
        known = null;
        throw error;
    });
    return known;
}
