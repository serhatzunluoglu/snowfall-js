import { defineConfig } from "tsup";

export default defineConfig([
    {
        entry: { index: "src/index.ts" },
        format: ["esm", "cjs"],
        dts: true,
        target: "es2020",
    },
    {
        entry: { react: "src/react.tsx" },
        format: ["esm", "cjs"],
        dts: true,
        target: "es2020",
        external: ["react", "react/jsx-runtime"],
        banner: { js: '"use client";' },
    },
    {
        entry: { "snowfall.global": "src/index.ts" },
        format: ["iife"],
        globalName: "SnowfallJS",
        minify: true,
        target: "es2020",
        outExtension: () => ({ js: ".js" }),
    },
]);
