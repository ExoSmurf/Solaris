<p align="center">
  <img src="docs/banner.webp" width="100%" alt="Solaris: Exo's Minecraft terrains. A black hole made of blocks, with a slowly turning orange disk.">
</p>

<p align="center">
  A portfolio of Minecraft terrains and renders, built as a solar system.<br>
  Instead of scrolling through a list of projects, you fly between planets.
</p>

<p align="center">
  <a href="https://exo-terrain.xyz/"><b>exo-terrain.xyz</b></a>
</p>

## Every planet is a world

<img src="docs/earth.webp" width="100%" alt="Recording: Earth made of blocks next to a panel with its renders. After every click on a render the planet turns to its place, and a line joins the two.">

Each render has its own place on the planet. Pick one, and the planet turns to it. Like the terrain? One click adds it to your commission as a reference.

The ISS flies around Earth too. Click it to see the last three photos NASA published from it.

## Cook your own world

<img src="docs/kitchen.webp" width="100%" alt="Recording: the world kitchen. A bare volcano is painted by hand: black rock, jungle, a dark beach, a sea around it, trees, and lava from the crater. Then the finished world is served and ordered: a scan turns it into a hologram, and it lands in the brief under the name Flambéed volcano.">

A world is hard to describe, so the commission has a kitchen. Pick a shape, paint it with blocks, water and lava, or press "Surprise me". The rough version goes to your brief with its name, a picture and a list of blocks. [Try it](https://exo-terrain.xyz/commission?kitchen).

## Not everything is mapped yet

<img src="docs/aerolith.webp" width="100%" alt="Recording: Aerolith, islands of rock around a glowing blue core. Satellites shine at it, and the panel shows how much of it is mapped.">

Planets without renders are mapped by satellites. They leave their station, uncover the ground piece by piece, and fly back. Mapped places slowly get lost again, so the work never ends.

## Reviews are in the sky

<img src="docs/reviews.webp" width="100%" alt="Recording: a constellation in the shape of a cube, where every star is a review from a client. Then the camera turns to the next constellation.">

Three constellations hang above the system: a block, a pickaxe and a sword. Every star in them is a review from a client.

## Take a planet home

<img src="docs/cube.webp" width="60%" alt="Printed page: Earth unfolded into six sides with tabs for glue, ready to cut out.">

Press Ctrl+P next to any world, even the black hole. Instead of the page, you get a paper cube to cut out and glue.

## Running it

You need Node.js.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | puts the finished site in `dist/` |
| `npm run lint` and `npm run typecheck` | ESLint and TypeScript |
| `npm run test:unit` | unit tests (Vitest) |
| `npm run test:e2e` | browser tests (Playwright) |

## How it works

- **Scene:** Three.js, with no React. Most planets are built from blocks in code, and shaders move the blocks, the stars and the black hole.
- **Interface:** React and TypeScript. One object connects it with the scene: the interface reads the state from it and sends it commands.
- **Kitchen:** the ground is a grid of block heights. Only the changed tiles are drawn again, and a Web Worker looks for the rivers, so painting stays smooth. The world on the plate is saved in your browser.
- **Phones:** a separate, light page without 3D.
- **Links:** `/earth` takes you straight to Earth, `/reviews` to the reviews, and `/commission` to a commission. Every render has its own address too. All of them have their own card when you share them.
- **Keys:** arrows, Enter and Esc move you around. Press `?` to see all the keys.

---
<img src="docs/planets.webp" align="right" width="120" alt="">
<br><br>
Not an official Minecraft product.
