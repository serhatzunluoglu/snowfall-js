import { useEffect, useRef, type CSSProperties } from "react";
import { SnowfallEngine, defaultOptions, type SnowfallOptions } from "./engine";

export interface SnowfallProps extends Partial<SnowfallOptions> {
    /** Cover the whole viewport (`position: fixed`). Set to `false` to fill the nearest positioned parent instead. */
    fullScreen?: boolean;
    /** Stacking order of the canvas. */
    zIndex?: number;
    /** Pause the animation without unmounting. */
    paused?: boolean;
    className?: string;
    style?: CSSProperties;
}

/**
 * Falling snow for React and Next.js. Renders a single canvas that never blocks clicks.
 * Safe to render from Server Components: the engine only starts in the browser after mount.
 */
export function Snowfall({ fullScreen = true, zIndex = 9990, paused = false, className, style, ...options }: SnowfallProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const engineRef = useRef<SnowfallEngine | null>(null);
    const optionsKey = JSON.stringify(options);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const engine = new SnowfallEngine(canvas);
        engineRef.current = engine;
        return () => {
            engine.destroy();
            engineRef.current = null;
        };
    }, []);

    useEffect(() => {
        engineRef.current?.setOptions({ ...defaultOptions, ...(JSON.parse(optionsKey) as Partial<SnowfallOptions>) });
    }, [optionsKey]);

    useEffect(() => {
        const engine = engineRef.current;
        if (!engine) return;
        if (paused) engine.stop();
        else engine.start();
    }, [paused]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={className}
            style={{
                position: fullScreen ? "fixed" : "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
                zIndex,
                ...style,
            }}
        />
    );
}

export default Snowfall;
