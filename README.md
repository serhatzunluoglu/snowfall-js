<a href="docs/demo.mp4"><picture><source srcset="docs/demo.webp" type="image/webp"><img src="docs/demo.gif" alt="snowfall-js falling snow effect on a web page" width="840" height="548"></picture></a>

# snowfall-js: falling snow effect for React, Next.js and JavaScript

[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![TypeScript](https://img.shields.io/badge/types-TypeScript-3178c6.svg)](src/engine.ts) ![No dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)

**[Live demo](https://serhatzunluoglu.github.io/snowfall-js/)**

A soft, layered snowfall animation for any website: a drop-in `<Snowfall />` component for React and Next.js, and a small API for plain JavaScript. It draws on a single canvas, never blocks clicks, and responds to scrolling with a gust of wind. Good for Christmas, New Year and winter themes.

- Three depth layers: small distant flakes, mid-size flakes, and a few large blurry ones close to the viewer.
- Flakes sway and drift on a gentle breeze. Scrolling pushes them up or down, then the air calms down.
- Fast flakes stretch slightly along their path, so motion reads as motion and not as dots jumping.
- Around 1 ms per frame on a laptop with 560 flakes. Fewer flakes and 1x resolution on phones.
- Works with Server Components and the App Router. The engine starts only in the browser.
- Pauses in background tabs and stays hidden for visitors who turn on reduced motion.
- No dependencies. TypeScript types included.

## Install

The package is not on npm yet. Install it from GitHub. The build runs on install.

```bash
npm install github:serhatzunluoglu/snowfall-js
```

## React and Next.js

Render `<Snowfall />` once, close to the root. It covers the viewport with a fixed canvas.

```tsx
// app/layout.tsx
import { Snowfall } from "snowfall-js/react";

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body>
                {children}
                <Snowfall />
            </body>
        </html>
    );
}
```

The component file is already marked `"use client"`, so a Server Component layout can import it directly. Because it sits in the layout, the snow keeps falling when the visitor moves between pages.

In the Pages Router, put it in `pages/_app.tsx`:

```tsx
import type { AppProps } from "next/app";
import { Snowfall } from "snowfall-js/react";

export default function App({ Component, pageProps }: AppProps) {
    return (
        <>
            <Component {...pageProps} />
            <Snowfall />
        </>
    );
}
```

### Props

Every [option](#options) is also a prop. Changing a prop updates the running animation without restarting it.

| Prop | Default | |
| --- | --- | --- |
| `fullScreen` | `true` | `true` fixes the canvas to the viewport. `false` fills the nearest positioned parent. |
| `paused` | `false` | Stops the animation and clears the canvas. |
| `zIndex` | `9990` | Stacking order of the canvas. |
| `className`, `style` | | Passed to the canvas. |

### Snow inside one element

```tsx
<div style={{ position: "relative", height: 400 }}>
    <Hero />
    <Snowfall fullScreen={false} desktopCount={150} mobileCount={60} zIndex={1} />
</div>
```

The parent needs `position: relative` (or any non-static position).

### Only in winter

```tsx
"use client";
import { Snowfall } from "snowfall-js/react";

const month = new Date().getMonth();
const isWinter = month === 11 || month <= 1;

export function SeasonalSnow() {
    return isWinter ? <Snowfall /> : null;
}
```

### Let visitors turn it off

```tsx
"use client";
import { useState } from "react";
import { Snowfall } from "snowfall-js/react";

export function SnowToggle() {
    const [paused, setPaused] = useState(false);
    return (
        <>
            <button onClick={() => setPaused((p) => !p)}>{paused ? "Let it snow" : "Stop the snow"}</button>
            <Snowfall paused={paused} />
        </>
    );
}
```

## Without React

```ts
import { mountSnowfall } from "snowfall-js";

const snow = mountSnowfall({ flakeScale: 1.5 });

snow.stop();
snow.start();
snow.setOptions({ color: "#ffffff", desktopCount: 300 });
snow.destroy();
```

`mountSnowfall` adds a canvas to `document.body` and starts the animation. Pass `container` to draw inside a specific element and `autoStart: false` to start it yourself.

To control your own canvas, use the engine directly:

```ts
import { SnowfallEngine } from "snowfall-js";

const engine = new SnowfallEngine(document.querySelector("canvas")!, { flakeScale: 1.2 });
engine.start();
```

The engine sizes the drawing buffer from the canvas's CSS size and follows it when it changes. `destroy()` stops it and removes its listeners but leaves the canvas in place.

### Script tag

`npm run build` also writes `dist/snowfall.global.js`, a 7 KB file that exposes `window.SnowfallJS`. Host it with your site:

```html
<script src="/snowfall.global.js"></script>
<script>
    SnowfallJS.mountSnowfall();
</script>
```

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `flakeScale` | `1.3` | Flake size. `1` is small, `1.6` is large. |
| `color` | `"#def0ff"` | Any CSS color. The default is a cold white meant for dark or photo backgrounds. On white pages, try a light grey-blue such as `"#a9bfd6"`. |
| `opacity` | `0.92` | Overall opacity, 0 to 1. |
| `blurScale` | `1` | Edge softness. `0.5` is crisp, `1.5` is dreamy. |
| `desktopCount` | `560` | Flakes on wide screens. |
| `mobileCount` | `210` | Flakes below `mobileBreakpoint`. |
| `mobileBreakpoint` | `768` | Canvas width in px where mobile settings start. |
| `speedScale` | `1` | Fall speed. `0.6` is a slow drift, `1.5` is a storm. |
| `driftScale` | `1` | Sideways drift. `0` makes flakes fall straight down. |
| `swayAmount` | `20` | Side to side sway. |
| `fadeInSeconds` | `1.8` | Fade-in when the snow starts. |
| `scrollWind` | `300` | Strongest gust scrolling can make. `0` turns scroll wind off. |
| `scrollSensitivity` | `13` | How much a scroll turns into wind. |
| `windSettleSeconds` | `3.6` | How long the air takes to calm down after scrolling. |
| `streaks` | `true` | Stretch fast flakes along their path. |
| `maxPixelRatio` | `1.4` | Resolution limit on high-DPI screens. Phones always use 1x. |
| `pauseWhenHidden` | `true` | Pause in background tabs. |
| `respectReducedMotion` | `true` | Hide the snow when the visitor prefers reduced motion. |
| `layers` | see below | Depth layers from far to near. |

Each layer sets its share of the flakes, a radius range in px, a fall speed range in px per second, and an opacity range:

```ts
layers: [
    { share: 0.45, size: [0.95, 1.55], speed: [24, 44], opacity: [0.35, 0.76] },
    { share: 0.535, size: [1.6, 2.8], speed: [46, 78], opacity: [0.35, 0.76] },
    { share: 0.015, size: [4.5, 7], speed: [155, 205], opacity: [0.16, 0.32] },
],
```

Shares do not need to add up to 1. `flakeScale` and `speedScale` multiply every layer.

## Browser support

Any browser with Canvas 2D and ES2020: Chrome, Edge, Firefox, and Safari 14 and later. Tested in Chromium and WebKit, on desktop and phone widths, in a Next.js 16 app (production build and dev mode with Strict Mode).

## Development

```bash
npm install
npm run build
open demo/index.html
```

`npm run dev` rebuilds on change. `npm run typecheck` runs TypeScript.

## License

[MIT](LICENSE)
