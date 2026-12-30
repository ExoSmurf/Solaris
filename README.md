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

## Not everything is mapped yet

<img src="docs/aerolith.webp" width="100%" alt="Recording: Aerolith, islands of rock around a glowing blue core. Satellites shine at it, and the panel shows how much of it is mapped.">

Planets without renders are mapped by satellites. They leave their station, uncover the ground piece by piece, and fly back. Mapped places slowly get lost again, so the work never ends.

## Reviews are in the sky

<img src="docs/reviews.webp" width="100%" alt="Recording: a constellation in the shape of a cube, where every star is a review from a client. Then the camera turns to the next constellation.">

Three constellations hang above the system: a block, a pickaxe and a sword. Every star in them is a review from a client.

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

<img src="docs/planets.webp" align="right" width="150" alt="">

- **Scene:** Three.js, with no React. Most planets are built from blocks in code, and shaders move the blocks, the stars and the black hole.
- **Interface:** React and TypeScript. One object connects it with the scene: the interface reads the state from it and sends it commands.
- **Phones:** a separate, light page without 3D.
- **Links:** `/earth` takes you straight to Earth, `/reviews` to the reviews, and `/commission` to a commission. Each of them has its own card when you share it.

---

Not an official Minecraft product.
