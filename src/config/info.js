/**
 * @typedef {object} BodyInfo
 * @property {string} name
 * @property {string} [text]
 * @property {string} [code]
 * @property {string} [diameter]
 * @property {string} [mass]
 * @property {string} [resources]
 * @property {string} [orbitalPeriod]
 * @property {string} [temperature]
 * @property {string} [axialTilt]
 * @property {string[]} [images]
 * @property {string} [preview]
 */

/** @type {Record<string, BodyInfo>} */
export const bodyInfo = {
    sun: {
        name: 'Sun',
        images: [],
        preview: 'sun',
    },
    venus: {
        name: 'Venus',
        text: 'Planet Venus is a rugged, orange-hued world known for its vast Gravel Wastes and Granite Highlands. The Gravel Wastes are expansive, unstable areas filled with gravel, creating a challenging terrain with frequent collapses.These biomes are ideal for gathering flint but are hazardous to navigate. The Granite Highlands feature towering granite cliffs and plateaus, offering an abundance of granite and occasional iron and copper veins embedded in the rock. The thin atmosphere casts a dusty haze over the landscape, giving the planet a unique, eerie appearance that adds to the adventurous exploration and resource-gathering experience.',
        code: 'VE-57',
        diameter: '8,507 Blocks',
        mass: '760,200 kBl',
        resources: 'Gold,<br>Sand,<br>&nbsp;Lumicite*',
        orbitalPeriod: 'Orbital Period:<br>462 Days',
        temperature: 'Temperature:<br>352°C / 665.6°F',
        axialTilt: 'Axial Tilt:<br>3°',
        images: ['cares', 'caresOther', 'mesa', 'mesas', 'mesass'],
        preview: 'venus',
    },
    earth: {
        name: 'Earth',
        text: "Planet Earth is a mysterious, cube-shaped planet orbiting a distant star. Its surface is a patchwork of biomes, from dense forests to vast deserts, each teeming with blocky life. The planet's core is a giant, pulsating redstone crystal, believed to power the strange gravity that keeps everything in its place. Rich in resources like iron, gold, and diamonds, Minecraft Earth is a miner's paradise. The planet's atmosphere is thick with pixelated clouds, and the sky shifts colors in a mesmerizing, digital pattern. Rumors suggest ancient structures and hidden treasures lie deep underground, waiting to be discovered.",
        code: 'ER-23',
        diameter: '9,120 Blocks',
        mass: '921,090 kBl',
        resources: 'Diamonds,<br>Soils,<br>&nbsp;Velvetvine*,<br>Redstone ',
        orbitalPeriod: 'Orbital Period:<br>365.25 days',
        temperature: 'Temperature:<br>15°C / 59°F',
        axialTilt: 'Axial Tilt: <br>23.5°',
        images: ['preview', '1kx1khonor2', '323', 'Tython', 'def', 'orax', 'explo', 'key'],
        preview: 'earth',
    },
    moon: {
        name: 'Moon',
    },
    saturn: {
        name: 'Saturn',
        text: "SA-42, commonly known as Saturn, is a mesmerizing gas giant, renowned for its stunning rings of ice and rock that encircle the planet in a beautiful display. The upper atmosphere of Saturn is a dynamic, swirling mass of yellow, orange, and brown clouds, where floating islands of solid matter drift amidst the gaseous layers. Despite its harsh and turbulent environment, Saturn is rich in rare and valuable resources. Explorers can find Hydrocrystals floating within the atmosphere, Gasblossom plants glowing in the upper layers, and Etherium Ore embedded in the drifting islands. The planet's frequent storms charge Stormstone with immense energy, while Ring Ice harvested from the rings is sought after for advanced crafting. Saturn's unique environment offers a wealth of exotic materials, making it a challenging yet rewarding destination for adventurers.",
        code: 'SA-42',
        diameter: '83,192 Blocks',
        mass: '12,291,630 kBl',
        resources: '&nbsp;Ring Ice*,<br>Terracota,<br>Gases,<br>&nbsp;Hydrocrystals',
        orbitalPeriod: 'Orbital Period:<br>10,756 days',
        temperature: 'Temperature:<br>-178°C / -288.4',
        axialTilt: 'Axial Tilt: <br>26.7°',
        images: [],
        preview: 'saturn',
    },
    pluto: {
        name: 'Pluto',
        text: "PL-09, commonly known as Pluto, is a remote and desolate dwarf planet, drifting at the edge of the solar system with a wide, elliptical orbit that spans centuries. Its frozen surface is a landscape of jagged ice cliffs, steep dirt hills, and deep impact craters, all shrouded in a dim, bluish twilight. Despite its isolation and extreme cold, Pluto harbors rare and valuable materials beneath its icy crust. Explorers can find Froststone, a unique mineral that glows faintly in the dark, and Ice Crystals, which are essential for crafting advanced tools and equipment. The planet's surface is also rich in Frozen Gas deposits, which can be harvested for fuel and energy. The harsh conditions and sparse resources make PL-09 a challenging yet intriguing destination for adventurers seeking to uncover its secrets.",
        code: 'PL-09',
        diameter: '7,370 Blocks',
        mass: '1,310,000 kBl',
        resources: '&nbsp;Froststone*,<br>&nbsp;Ice Crystals*,<br>Frozen Gas,<br>Stones',
        orbitalPeriod: 'Orbital Period:<br>732 days',
        temperature: 'Temperature:<br>-223°C / -369.4',
        axialTilt: 'Axial Tilt: <br>12.5°',
        images: ['cany'],
        preview: 'pluto',
    },
    blackhole: {
        name: 'BlackHole',
        images: [],
        preview: 'blackhole',
    },
    pyrox: {
        name: 'Pyrox',
        text: "Planet Pyrox is a desolate, rocky world characterized by its harsh, volcanic landscape and extreme temperatures. The surface is dotted with active volcanoes, molten lava rivers, and jagged rock formations. The atmosphere is thin and filled with ash, creating a dim, reddish haze that obscures the sky. Despite its inhospitable environment, Pyrox is rich in valuable resources such as Pyroxium Ore, a rare mineral used in advanced technology and crafting. The planet's extreme conditions make it a challenging but rewarding destination for resource gathering and exploration.",
        code: 'PY-01',
        diameter: '6,371 Blocks',
        mass: '1,090,230 kBl',
        resources: '&nbsp;Pyroxium Ore*,<br>Basalt,<br>Obsidian',
        orbitalPeriod: 'Orbital Period:<br>102 days',
        temperature: 'Temperature:<br>300°C / 572°F',
        axialTilt: 'Axial Tilt: <br>23.5°',
        images: ['Nether', 'volcano'],
        preview: 'pyrox',
    },
    pyroxBlob1: {
        name: 'Pyrox Blob',
        images: [],
    },
    pyroxBlob2: {
        name: 'Pyrox Blob',
        images: [],
    },
    pyroxBlob3: {
        name: 'Pyrox Blob',
        images: [],
    },
    pyroxBlob4: {
        name: 'Pyrox Blob',
        images: [],
    },
    mirethul: {
        name: 'Mirethul',
        text: "Planet Mirethul is a mysterious, swampy world characterized by its dense, fog-laden atmosphere and treacherous terrain. The surface is covered in vast marshlands, with stagnant pools of murky water and thick vegetation that obscures visibility. Mirethul's unique ecosystem is home to a variety of strange and exotic creatures, adapted to the planet's harsh conditions. The atmosphere is rich in Mirethium Gas, a valuable resource used in advanced technology and crafting. Despite its inhospitable environment, Mirethul offers opportunities for exploration and resource gathering for those brave enough to navigate its dangers.",
        code: 'MI-22',
        diameter: '5,001 Blocks',
        mass: '820,070 kBl',
        resources: '&nbsp;Mirethium Gas*,<br>Swamp Soil,<br>Marshwood',
        orbitalPeriod: 'Orbital Period:<br>729 days',
        temperature: 'Temperature:<br>25°C / 77°F',
        axialTilt: 'Axial Tilt: <br>15°',
        images: [],
        preview: 'mirethul',
    },
    aerolith: {
        name: 'Aerolith',
        text: "Planet Aerolith is a floating, gaseous world characterized by its ethereal atmosphere and unique, cloud-like terrain. The surface is composed of dense clouds and gaseous formations that shift and change shape, creating a surreal and ever-changing landscape. Aerolith's atmosphere is rich in Aerolithium Gas, valuable to some, scary to the rest gas that allows user to shapeshift. The planet's low gravity allows for the formation of floating islands made of solidified gas, which can be explored for rare minerals and resources. Despite its inhospitable environment, Aerolith offers opportunities for exploration and resource gathering for those willing to brave its challenges.",
        code: 'AE-33',
        diameter: '19,502 Blocks',
        mass: '600,000 kBl',
        resources: '&nbsp;Aerolithium Gas*,<br>Cloudstone,<br>Gaseous Crystals',
        orbitalPeriod: 'Orbital Period:<br>365 days',
        temperature: 'Temperature:<br>-10°C / 14°F',
        axialTilt: 'Axial Tilt: <br>10°',
        images: [],
        preview: 'aerolith',
    },
    skarnis: {
        name: 'Skarnis',
        text: "Planet Skarnis is a rocky, mountainous world characterized by its rugged terrain and harsh climate. The surface is dominated by towering mountains, deep valleys, and rocky outcrops, creating a challenging environment for exploration. Skarnis is rich in valuable minerals and ores, including Skarnite, a rare resource used in spaceship technology. The planet's atmosphere is thin and cold, with frequent storms that can make navigation difficult. The far backside of the planet is perpetually shadowed, creating a frigid and inhospitable environment. Despite its inhospitable conditions, Skarnis offers opportunities for resource gathering and adventure for those willing to brave its challenges.",
        code: 'SK-44',
        diameter: '29,345 Blocks',
        mass: '1,234,567 kBl',
        resources: '&nbsp;Skarnite*,<br>Rocky Soil,<br>Mountain Crystals',
        orbitalPeriod: 'Orbital Period:<br>400 days',
        temperature: 'Temperature:<br>5°C / 41°F',
        axialTilt: 'Axial Tilt: <br>20°',
        images: [],
        preview: 'skarnis',
    },
    neptune: {
        name: 'Neptune',
        text: "Planet Neptune is a distant, icy world characterized by its frigid temperatures and vast frozen landscapes. The surface is covered in thick layers of ice and snow, with towering ice formations and deep crevasses. Neptune's atmosphere is thin and cold, with strong winds that whip across the surface. Neptune is rich in valuable resources such as Ice Crystals. The planet's unique environment might soon be researchable, so far the atmospheric pressure is higher than deepest oceans of earth.",
        code: 'NE-55',
        diameter: '7,021 Blocks',
        mass: '1,500,000 kBl',
        resources: '&nbsp;Ice Crystals*,<br>Frozen Soil,<br>Snowy Rocks',
        orbitalPeriod: 'Orbital Period:<br>165 years',
        temperature: 'Temperature:<br>-214°C / -353°F',
        axialTilt: 'Axial Tilt: <br>28°',
        images: [],
        preview: 'neptune',
    },
};
