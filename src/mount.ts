import { SnowfallEngine, type SnowfallOptions } from "./engine";

export interface MountOptions extends Partial<SnowfallOptions> {
    /** Element to draw into. Defaults to `document.body`, where the snow covers the whole viewport. A custom container needs `position: relative` or similar. */
    container?: HTMLElement;
    /** Stacking order of the canvas. */
    zIndex?: number;
    /** Start the animation right away. */
    autoStart?: boolean;
}

export interface SnowfallHandle {
    readonly engine: SnowfallEngine;
    readonly canvas: HTMLCanvasElement;
    start(): void;
    stop(): void;
    setOptions(options: Partial<SnowfallOptions>): void;
    /** Stops the animation and removes the canvas from the page. */
    destroy(): void;
}

/** Creates a canvas, adds it to the page and starts the snow. Useful outside React. */
export function mountSnowfall(options: MountOptions = {}): SnowfallHandle {
    const { container, zIndex = 9990, autoStart = true, ...snowOptions } = options;
    const host = container ?? document.body;
    const canvas = document.createElement("canvas");
    canvas.className = "snowfall-canvas";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
        position: host === document.body ? "fixed" : "absolute",
        top: "0",
        left: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: String(zIndex),
    });
    host.appendChild(canvas);

    const engine = new SnowfallEngine(canvas, snowOptions);
    if (autoStart) engine.start();

    return {
        engine,
        canvas,
        start: () => void engine.start(),
        stop: () => void engine.stop(),
        setOptions: (next) => void engine.setOptions(next),
        destroy: () => {
            engine.destroy();
            canvas.remove();
        },
    };
}
