export interface Review {
    quote: string;
    author: string;
    year: number;
}

/** Selected client reviews from the public Discord channel, quoted word for word. */
export const reviews: Review[] = [
    { quote: 'I had a world better than I could have ever imagined!', author: 'dictatorphil', year: 2020 },
    { quote: 'Fast work, good communication, really good results 10/10', author: 'honor', year: 2024 },
    { quote: 'Very quick, Did everything I asked, Corrected everything I asked too!', author: 'b01w', year: 2021 },
    { quote: 'Ecstatic with the result and the service was incredible.', author: 'Eufamis', year: 2023 },
    { quote: 'Exo was quick and completed my map without any issues.', author: 'Puggie', year: 2021 },
    { quote: '...the map he made from the references I showed him was highly accurate...', author: 'WalnutJones', year: 2021 },
    { quote: 'Exo doesn’t make Minecraft maps, he makes worlds.', author: 'PlayfulHen28032', year: 2020 },
];
