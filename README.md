<div align="center">
  <img src="public/icons/icon-192.png" alt="UWU GT Emblem" width="96" height="96" />
  <h1>UWU GT</h1>
  <p><strong>60 FPS Procedural 3D Sunset Arcade Browser Racing Game &amp; Installable PWA</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Three.js-WebGL2-ff3b1d?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
    <img src="https://img.shields.io/badge/React-19-06b6d4?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/PWA-Installable-f59e0b?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA Ready" />
  </p>
</div>


<img width="1600" height="372" alt="cover" src="https://github.com/user-attachments/assets/85936e48-4f83-4f89-bbdd-5091b992bfa6" />


---

## Overview

**UWU GT** is a fast-paced 3D arcade racing game built from the ground up with **Three.js**, **React**, **TypeScript**, **Tailwind CSS**, and the **Web Audio API**. Every car, circuit, sky dome, procedural texture, particle pool, and 6-gear engine sound is generated entirely in code with zero external 3D model dependencies—engineered to hold a smooth **60 FPS** on desktop and mobile browsers.

---

## Gameplay Showcase



---

## Key Features

### Procedural 3D World & Visuals
- **Closed-Loop Spline Circuits**: Multi-lane asphalt tracks generated via `THREE.CatmullRomCurve3` with smooth elevation profiles, sweeping corners, checkered start/finish gantry, rumble curbs, and `300m / 200m / 100m` braking boards.
- **Scrolling Directional Barriers**: Continuous guardrails featuring an animated glowing green-and-black chevron (`>>>`) emissive texture guiding players into upcoming turns.
- **Cinematic Lighting & Selective Bloom**: `ACESFilmicToneMapping` paired with thresholded `UnrealBloomPass` so only taillights, brake calipers, headlights, Nitro exhaust flames, underglow strips, and chevron barriers bloom cleanly.
- **Instanced Trackside Scenery**: High-density palms/trees, spectator grandstands, sponsor billboards, and neon light arches rendered via `THREE.InstancedMesh` for minimal draw-call overhead.

### Arcade Physics, Cars & Audio
- **Playable GT Roster & Paint Garage**: Choose from distinct GT models (`Apex V8`, `Drift Spec`, `Turbo GT`), customize metallic PBR paint swatches, and race against 4 competitive AI rivals across **Easy**, **Medium**, and **Hard** presets.
- **Drift-to-Boost & Nitro**: Initiating a high-speed corner drift builds Drift Boost charge and releases blue/orange exhaust flame cones, sparks, and tire smoke particles.
- **6-Gear Web Audio Synth**: Procedural multi-harmonic engine synthesizer with gear shifts, redline rev-limiter, tire drift screech, Nitro whoosh, and collision impacts.
- **Live Telemetry & Persistent Leaderboard**: Circular RPM/speedometer gauge (slim pill telemetry on mobile), real-time 2D corner mini-map, live lap-split delta timer, and persistent `localStorage` lap records filtered by track.

### Mobile Optimization & Installable PWA
- **Responsive Mobile HUD**: Compact top telemetry bar, scaled corner mini-map, low-profile horizontal speedometer/gear/nitro pill, and `+6°` wider portrait camera FOV.
- **Multi-Touch Controls**: Auto-enabled ergonomic left/right steering pads, Nitro, Brake, Gas, and an optional **Auto-Accelerate** toggle using `pointerId` tracking to prevent stuck inputs or browser scroll/zoom.
- **Installable Progressive Web App**: Complete `manifest.webmanifest`, standard & maskable icons, iOS Safari home-screen support, versioned Service Worker (`uwu-gt-v1`), and an in-app **Install App** prompt.

---

## Controls

| Action | Desktop Keyboard | Mobile / Touch |
| :--- | :--- | :--- |
| **Accelerate** | `W` or `↑` | `GAS` pedal (or `AUTO` toggle) |
| **Brake / Reverse** | `S` or `↓` | `BRAKE` pedal |
| **Steer Left / Right** | `A` / `D` or `←` / `→` | Bottom-left `◀` / `▶` pads |
| **Nitro Boost** | `Space` | `NITRO` button |
| **Switch Camera** | `C` | Top-bar Camera button |
| **Mute / Unmute** | `M` | Top-bar Volume button |

---

## Project Structure

```text
├── docs/images/             # README showcase renders
├── public/
│   ├── icons/               # Standard & maskable PWA icons (SVG + PNG)
│   ├── manifest.webmanifest # Web App Manifest
│   └── sw.js                # Versioned Service Worker (Network-First HTML, Cache-First assets)
├── src/
│   ├── components/          # HUD, circular tachometer, 2D mini-map
│   ├── game/                # Three.js engine, track spline, procedural cars, audio synth, catalog
│   ├── hooks/               # PWA install & online state hooks
│   ├── App.tsx              # Application shell
│   └── main.tsx             # Entry point & Service Worker registration
└── index.html               # Mobile viewport & PWA meta tags
```

---

## Local Development

```bash
# Install dependencies
npm install

# Start the development server on http://localhost:3000
npm run dev

# Type-check
npm run lint

# Build for production
npm run build
```

## Deployment

Run `npm run build` and deploy the `dist/` directory to any static host such as **Vercel**, **Netlify**, **Render**, or **GitHub Pages**.

---

<div align="center">
  Built by <strong>Tharul Jayasundara</strong> · UWU GT
</div>
