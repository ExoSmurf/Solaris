export interface Review {
    quote: string;
    author: string;
    year: number;
}

/** Selected client reviews from the public Discord channel, quoted word for word. */
const quotes = {
    playfulHen: { quote: 'Exo doesn’t make Minecraft maps, he makes worlds.', author: 'PlayfulHen28032', year: 2020 },
    dictatorphil: { quote: 'I had a world better than I could have ever imagined!', author: 'dictatorphil', year: 2020 },
    walnutJones: { quote: '...the map he made from the references I showed him was highly accurate...', author: 'WalnutJones', year: 2021 },
    eufamis: { quote: 'Ecstatic with the result and the service was incredible.', author: 'Eufamis', year: 2023 },
    walor: { quote: '...did all the changes that was needed to make a amazing map for our server!', author: 'WALOR', year: 2023 },
    zi: { quote: 'Can’t expect a better outcome than what I had in mind...', author: 'zi', year: 2022 },
    swendel: { quote: 'made mmorpg map very good', author: 'swendel', year: 2020 },

    honor: { quote: 'Fast work, good communication, really good results 10/10', author: 'honor', year: 2024 },
    b01w: { quote: 'Very quick, Did everything I asked, Corrected everything I asked too!', author: 'b01w', year: 2021 },
    puggie: { quote: 'Exo was quick and completed my map without any issues.', author: 'Puggie', year: 2021 },
    kingzBee: { quote: 'Not to mention how fast and willing they were to quick changes!', author: 'KingzBee', year: 2025 },
    nightWolf: { quote: 'Exo was super efficient and quick in doing what I asked for...', author: 'NightWolf', year: 2021 },
    bootsjangles: { quote: 'Very quick world, completed the request perfectly and without issue.', author: 'Bootsjangles', year: 2021 },

    southlight: { quote: '...even able to provide ideas when I myself wasn’t exactly sure what I wanted.', author: 'Southlight', year: 2025 },
    zenMindset: { quote: 'Very Satisfied with the service and level of trust.', author: 'zen_mindset', year: 2021 },
    jorge: { quote: 'I have seen this man do a 32k by 16k in five days...', author: 'Jorge', year: 2020 },
    vitzual: { quote: '...it’s my first time using a payed building service and I was not disappointed!', author: 'Vitzual', year: 2020 },
    leAms: { quote: '...well do you really need something more than that ?', author: 'LeAms', year: 2022 },
} satisfies Record<string, Review>;

/**
 * Reviews in the sky, one group for each constellation from `config/constellations.ts`, in the same order.
 * A group has as many reviews as its constellation has stars.
 */
export const reviewGroups: { title: string; reviews: Review[] }[] = [
    {
        title: 'The result',
        reviews: [quotes.playfulHen, quotes.dictatorphil, quotes.walnutJones, quotes.eufamis, quotes.walor, quotes.zi, quotes.swendel],
    },
    {
        title: 'Speed',
        reviews: [quotes.honor, quotes.b01w, quotes.puggie, quotes.kingzBee, quotes.nightWolf, quotes.bootsjangles],
    },
    {
        title: 'Teamwork',
        reviews: [quotes.southlight, quotes.zenMindset, quotes.jorge, quotes.vitzual, quotes.leAms],
    },
];

/** The short list for the commission window. */
export const reviews: Review[] = [
    quotes.dictatorphil, quotes.honor, quotes.b01w, quotes.eufamis, quotes.puggie, quotes.walnutJones, quotes.playfulHen,
];
