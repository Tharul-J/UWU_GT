# UWU GT

A 60 FPS procedural 3D arcade racing game built with Three.js, React, TypeScript, Tailwind CSS, and the Web Audio API — featuring zero external 3D model dependencies and full installable PWA support.

## Features

- **Procedural 3D Circuits & Environments**: Smooth closed-loop spline circuits with elevation changes, glowing scrolling directional barriers, instanced trackside scenery, and multiple lighting presets.
- **Procedural GT Sports Cars**: Multiple playable GT cars with custom paint swatches, spinning alloy wheels, dynamic brake lights, underglow, selective bloom, and Nitro exhaust flames.
- **Web Audio Synth**: Real-time 6-gear engine synthesis, tire drift screech, collision audio, and Nitro boost effects.
- **Mobile & Desktop Ready**: Auto-enabled multi-touch steering/pedal controls, optional Auto-Accelerate, responsive HUD, and local persistent leaderboard (`localStorage`).
- **Installable PWA**: Includes Web App Manifest (`public/manifest.webmanifest`), custom icons, versioned Service Worker (`public/sw.js`), and an in-app install prompt.

## Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Deploy the generated `dist/` folder directly to Vercel, Netlify, or Render.
