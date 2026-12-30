<p align="center">
  <img src="docs/banner.webp" width="100%" alt="Solaris: Exo's Minecraft terrains. A black hole made of blocks, with a slowly turning orange disk.">
</p>

<p align="center">
  A portfolio of Minecraft terrains and renders, built as a solar system.<br>
  Instead of scrolling through a list of projects, you fly between planets.
</p>

<p align="center">
  <img src="docs/planets.webp" width="320" alt="A planet of blocks comes apart, and its pieces turn into the next planet: Earth, Pyrox and Venus.">
</p>

## Every planet is a world

<img src="docs/earth.webp" alt="Earth made of blocks, next to a panel with a render and a list of eight pictures. A line joins the picture with its place on the planet.">

Each render has its own place on the planet. Pick one, and the planet turns to it. Like the terrain? One click adds it to your commission as a reference.

## Not everything is mapped yet

<img src="docs/aerolith.webp" alt="Aerolith: islands of rock around a glowing blue core. The panel says that 31 percent of the planet is mapped.">

Planets without renders are mapped by satellites. They leave their station, uncover the ground piece by piece, and fly back. Mapped places slowly get lost again, so the work never ends.

## Reviews are in the sky

<img src="docs/reviews.webp" alt="A constellation in the shape of a cube. Every star is a review from a client, and the selected one is shown next to it.">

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

- **Scene:** Three.js, with no React. Most planets are built from blocks in code, and shaders move the blocks, the stars and the black hole.
- **Interface:** React and TypeScript. One object connects it with the scene: the interface reads the state from it and sends it commands.
- **Phones:** a separate, light page without 3D.
- **Links:** `/#earth` takes you straight to Earth, `/#reviews` to the reviews, and `/#commission` to a commission.

---

Not an official Minecraft product.
