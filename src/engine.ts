export type Range = readonly [min: number, max: number];

export interface SnowLayer {
    /** Relative share of flakes in this layer. Shares are normalised, they do not need to add up to 1. */
    share: number;
    /** Flake radius range in CSS pixels, before `flakeScale`. */
    size: Range;
    /** Fall speed range in CSS pixels per second, before `speedScale`. */
    speed: Range;
    /** Opacity range, 0 to 1. */
    opacity: Range;
}

export interface SnowfallOptions {
    /** Flake color. Any CSS color. */
    color: string;
    /** Flake size multiplier. */
    flakeScale: number;
    /** Overall opacity, 0 to 1. */
    opacity: number;
    /** Edge softness multiplier. Lower is crisper, higher is blurrier. */
    blurScale: number;
    /** Number of flakes on wide screens. */
    desktopCount: number;
    /** Number of flakes below `mobileBreakpoint`. */
    mobileCount: number;
    /** Canvas width in CSS pixels below which the mobile settings apply. */
    mobileBreakpoint: number;
    /** Fall speed multiplier. */
    speedScale: number;
    /** Sideways drift multiplier. `0` makes flakes fall straight down. */
    driftScale: number;
    /** Side to side sway amplitude. */
    swayAmount: number;
    /** Fade-in duration in seconds. */
    fadeInSeconds: number;
    /** Strongest wind that scrolling can create. `0` turns scroll wind off. */
    scrollWind: number;
    /** How strongly scroll distance turns into wind. */
    scrollSensitivity: number;
    /** Seconds for the wind to calm down after scrolling stops. */
    windSettleSeconds: number;
    /** Stretch fast flakes along their direction of travel. */
    streaks: boolean;
    /** Upper limit on canvas resolution on high-DPI screens. Mobile always renders at 1x. */
    maxPixelRatio: number;
    /** Pause while the browser tab is hidden. */
    pauseWhenHidden: boolean;
    /** Hide the effect for visitors who prefer reduced motion. */
    respectReducedMotion: boolean;
    /** Depth layers, from far to near. */
    layers: readonly SnowLayer[];
}

export const defaultOptions: SnowfallOptions = Object.freeze({
    color: "#def0ff",
    flakeScale: 1.3,
    opacity: 0.92,
    blurScale: 1,
    desktopCount: 560,
    mobileCount: 210,
    mobileBreakpoint: 768,
    speedScale: 1,
    driftScale: 1,
    swayAmount: 20,
    fadeInSeconds: 1.8,
    scrollWind: 300,
    scrollSensitivity: 13,
    windSettleSeconds: 3.6,
    streaks: true,
    maxPixelRatio: 1.4,
    pauseWhenHidden: true,
    respectReducedMotion: true,
    layers: Object.freeze([
        { share: 0.45, size: [0.95, 1.55], speed: [24, 44], opacity: [0.35, 0.76] },
        { share: 0.535, size: [1.6, 2.8], speed: [46, 78], opacity: [0.35, 0.76] },
        { share: 0.015, size: [4.5, 7], speed: [155, 205], opacity: [0.16, 0.32] },
    ]) as readonly SnowLayer[],
});

interface Flake {
    weight: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    phase: number;
    fall: number;
    radius: number;
    alpha: number;
    sway: number;
}

interface Sprite {
    image: HTMLCanvasElement;
    reach: number;
}

interface Air {
    time: number;
    wind: number;
    ease: number;
    breeze: number;
}

const SPRITE_PX = 64;
const EDGE_MARGIN = 34;

const between = (min: number, max: number) => min + Math.random() * (max - min);
const fromRange = (range: Range) => between(range[0], range[1]);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const smoothstep = (edge0: number, edge1: number, value: number) => {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
};

const toRgb = (color: string): [number, number, number] => {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [255, 255, 255];
    ctx.fillStyle = "#ffffff";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
};

/**
 * Draws falling snow onto a canvas you provide. Framework independent: React, Vue or plain DOM code can own the canvas.
 * The engine never touches `window` or `document` until it is constructed, so importing it during SSR is safe.
 */
export class SnowfallEngine {
    readonly canvas: HTMLCanvasElement;
    private options: SnowfallOptions;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly sprites = new Map<number, Sprite>();
    private readonly motionQuery: MediaQueryList | null;
    private readonly resizeObserver: ResizeObserver | null;
    private rgb: [number, number, number];
    private flakes: Flake[] = [];
    private layerEnds: number[] = [];
    private width = 0;
    private height = 0;
    private ratio = 1;
    private frameId = 0;
    private lastTime = 0;
    private elapsed = 0;
    private wind = 0;
    private lastScroll = 0;
    private wantsToRun = false;
    private destroyed = false;

    constructor(canvas: HTMLCanvasElement, options: Partial<SnowfallOptions> = {}) {
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("snowfall-js: 2D canvas context is not available");

        this.canvas = canvas;
        this.ctx = ctx;
        this.options = { ...defaultOptions, ...options };
        this.rgb = toRgb(this.options.color);
        this.layerEnds = this.computeLayerEnds();
        this.motionQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
        this.resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(this.measure) : null;

        if (this.resizeObserver) this.resizeObserver.observe(canvas);
        else window.addEventListener("resize", this.measure, { passive: true });
        document.addEventListener("visibilitychange", this.sync);
        this.motionQuery?.addEventListener?.("change", this.sync);

        this.measure();
    }

    /** True while frames are being drawn. */
    get isRunning(): boolean {
        return this.frameId !== 0;
    }

    /** Starts or resumes the animation. Safe to call repeatedly. */
    start(): this {
        if (this.destroyed) return this;
        this.wantsToRun = true;
        this.sync();
        return this;
    }

    /** Pauses the animation and clears the canvas. */
    stop(): this {
        this.wantsToRun = false;
        this.sync();
        this.clear();
        return this;
    }

    /** Applies new options while running. Only the parts that changed are rebuilt. */
    setOptions(options: Partial<SnowfallOptions>): this {
        if (this.destroyed) return this;
        const previous = this.options;
        const next = { ...previous, ...options };
        this.options = next;

        if (next.color !== previous.color) this.rgb = toRgb(next.color);
        if (next.color !== previous.color || next.blurScale !== previous.blurScale) this.sprites.clear();

        const layoutChanged =
            next.layers !== previous.layers ||
            next.desktopCount !== previous.desktopCount ||
            next.mobileCount !== previous.mobileCount ||
            next.mobileBreakpoint !== previous.mobileBreakpoint ||
            next.maxPixelRatio !== previous.maxPixelRatio;
        if (layoutChanged) {
            this.layerEnds = this.computeLayerEnds();
            if (next.layers !== previous.layers) this.flakes = [];
            this.measure();
        }

        this.sync();
        return this;
    }

    /** Stops the animation and removes every listener. The canvas element itself is left in place. */
    destroy(): void {
        if (this.destroyed) return;
        this.stop();
        this.destroyed = true;
        this.resizeObserver?.disconnect();
        window.removeEventListener("resize", this.measure);
        document.removeEventListener("visibilitychange", this.sync);
        this.motionQuery?.removeEventListener?.("change", this.sync);
        this.sprites.clear();
        this.flakes = [];
    }

    private computeLayerEnds(): number[] {
        const { layers } = this.options;
        const total = layers.reduce((sum, layer) => sum + layer.share, 0) || 1;
        let end = 0;
        return layers.map((layer) => (end += layer.share / total));
    }

    private readonly measure = (): void => {
        if (this.destroyed) return;
        const { options, canvas } = this;
        const width = Math.max(1, canvas.clientWidth);
        const height = Math.max(1, canvas.clientHeight);
        const compact = width < options.mobileBreakpoint;
        const count = compact ? options.mobileCount : options.desktopCount;

        if (this.flakes.length === count && this.width && this.height) {
            const scaleX = width / this.width;
            const scaleY = height / this.height;
            for (const flake of this.flakes) {
                flake.x *= scaleX;
                flake.y *= scaleY;
            }
        } else {
            this.flakes = Array.from({ length: count }, (_, index) => this.createFlake(index / count, width, height));
        }

        this.width = width;
        this.height = height;
        this.ratio = Math.min(window.devicePixelRatio || 1, compact ? 1 : options.maxPixelRatio);
        const pixelWidth = Math.round(width * this.ratio);
        const pixelHeight = Math.round(height * this.ratio);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    };

    private readonly sync = (): void => {
        const { options, canvas } = this;
        const reduced = Boolean(options.respectReducedMotion && this.motionQuery?.matches);
        const hidden = options.pauseWhenHidden && document.hidden;
        canvas.style.visibility = reduced ? "hidden" : "";

        if (this.wantsToRun && !reduced && !hidden && !this.destroyed) {
            if (this.frameId) return;
            this.lastTime = performance.now();
            this.lastScroll = window.scrollY;
            this.frameId = requestAnimationFrame(this.tick);
            return;
        }

        cancelAnimationFrame(this.frameId);
        this.frameId = 0;
    };

    private clear(): void {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    private createFlake(depth: number, width: number, height: number): Flake {
        const { layers } = this.options;
        const index = this.layerEnds.findIndex((end) => depth < end);
        const layer = layers[index === -1 ? layers.length - 1 : index];
        return {
            weight: 0.28 + 0.72 * depth,
            x: between(0, width),
            y: between(0, height),
            vx: 0,
            vy: 0,
            phase: between(0, Math.PI * 2),
            fall: fromRange(layer.speed),
            radius: fromRange(layer.size),
            alpha: fromRange(layer.opacity),
            sway: 0,
        };
    }

    private getSprite(radius: number): Sprite {
        const key = Math.round(radius * 20);
        const cached = this.sprites.get(key);
        if (cached) return cached;

        const half = SPRITE_PX / 2;
        const core = key / 20;
        const softness = (0.8 + 0.85 * smoothstep(2.3, 5.4, core)) * this.options.blurScale;
        const reach = core * softness + 0.7;
        const image = document.createElement("canvas");
        image.width = image.height = SPRITE_PX;
        const ctx = image.getContext("2d");
        if (ctx) {
            const pixels = ctx.createImageData(SPRITE_PX, SPRITE_PX);
            const unit = reach / half;
            const [r, g, b] = this.rgb;
            for (let row = 0; row < SPRITE_PX; row++) {
                for (let col = 0; col < SPRITE_PX; col++) {
                    const distance = Math.hypot(col + 0.5 - half, row + 0.5 - half) * unit;
                    const index = (row * SPRITE_PX + col) * 4;
                    pixels.data[index] = r;
                    pixels.data[index + 1] = g;
                    pixels.data[index + 2] = b;
                    pixels.data[index + 3] = Math.round((1 - smoothstep(core * 0.25, reach, distance)) * 255);
                }
            }
            ctx.putImageData(pixels, 0, 0);
        }

        const sprite = { image, reach };
        this.sprites.set(key, sprite);
        return sprite;
    }

    private readScroll(dt: number): void {
        const { options } = this;
        const scroll = window.scrollY;
        const delta = scroll - this.lastScroll;
        this.lastScroll = scroll;

        this.wind *= Math.exp((-Math.LN10 * dt) / options.windSettleSeconds);
        if (delta !== 0 && Math.abs(delta) < this.height) {
            const push = clamp(delta * options.scrollSensitivity, -options.scrollWind, options.scrollWind);
            this.wind += (push - this.wind) * (1 - Math.exp(-dt * 16));
        }
    }

    private step(flake: Flake, dt: number, air: Air): void {
        const { options, width, height } = this;
        const { weight } = flake;
        flake.sway = Math.sin(flake.phase + air.time * (0.9 + weight));
        const eddy = Math.sin(flake.x / 115 + flake.y / 180 + air.time * 0.85);
        const gust = Math.abs(air.wind) * (0.42 + 0.36 * eddy);
        const goalX = weight * ((air.breeze + options.swayAmount * flake.sway) * options.driftScale + gust);
        const goalY = flake.fall * options.speedScale - weight * air.wind * (0.88 + 0.17 * eddy);

        flake.vx += (goalX - flake.vx) * air.ease;
        flake.vy += (goalY - flake.vy) * air.ease;
        flake.x += flake.vx * dt;
        flake.y += flake.vy * dt;

        if (flake.x > width + EDGE_MARGIN) flake.x = -EDGE_MARGIN;
        else if (flake.x < -EDGE_MARGIN) flake.x = width + EDGE_MARGIN;

        if (flake.y > height + EDGE_MARGIN || flake.y < -EDGE_MARGIN) {
            flake.y = flake.y > height ? -EDGE_MARGIN : height + EDGE_MARGIN;
            flake.x = between(0, width);
        }
    }

    private draw(flake: Flake, fade: number): void {
        const { options, ctx, ratio } = this;
        const speed = Math.hypot(flake.vx, flake.vy);
        const stretch = options.streaks ? Math.min(14, speed * 0.026 + Math.max(0, speed - 120) * 0.027) : 0;
        const alpha =
            flake.alpha * options.opacity * fade * (0.86 + 0.14 * flake.sway) * (1 - 0.45 * smoothstep(0, 12, stretch));
        if (alpha < 0.004) return;

        const sprite = this.getSprite(flake.radius);
        const reach = sprite.reach * options.flakeScale;
        const along = reach + stretch * options.flakeScale;
        const cos = speed > 0.01 ? flake.vx / speed : 0;
        const sin = speed > 0.01 ? flake.vy / speed : 1;

        ctx.globalAlpha = alpha;
        ctx.setTransform(ratio * cos, ratio * sin, -ratio * sin, ratio * cos, ratio * flake.x, ratio * flake.y);
        ctx.drawImage(sprite.image, -along, -reach, along * 2, reach * 2);
    }

    private readonly tick = (now: number): void => {
        const { options } = this;
        const dt = Math.min(0.05, (now - this.lastTime) / 1000 || 1 / 60);
        this.lastTime = now;
        this.elapsed += dt;
        this.readScroll(dt);

        const time = this.elapsed;
        const air: Air = {
            time,
            wind: this.wind,
            ease: 1 - Math.exp(-dt * 6),
            breeze: 20 + 12 * Math.sin(time * 0.58) + 5 * Math.sin(time * 1.41),
        };
        const fade = options.fadeInSeconds > 0 ? Math.min(1, time / options.fadeInSeconds) : 1;

        this.clear();
        for (const flake of this.flakes) {
            this.step(flake, dt, air);
            this.draw(flake, fade);
        }
        this.ctx.globalAlpha = 1;

        this.frameId = requestAnimationFrame(this.tick);
    };
}
