// Builds a single self-contained HTML preview (local mode, rule-based coach) from the real app source.
// Usage: node scripts/build-preview.mjs [outFile]
// Library stand-ins in preview/shims are used ONLY here so the preview can be built offline.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.FORMAI_NODE_MODULES ? path.join(process.env.FORMAI_NODE_MODULES, 'x.js') : path.join(root, 'package.json'));
const esbuild = require('esbuild');
const tw = require('tailwindcss');
const out = process.argv[2] ?? path.join(root, 'preview', 'formai-preview.html');

const js = await esbuild.build({
  entryPoints: [path.join(root, 'preview/entry.tsx')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020',
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_PAYMENTS_ENABLED': '"false"', 'process.env.NEXT_PUBLIC_SUPABASE_URL': '""', 'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': '""' },
  alias: {
    '@': path.join(root, 'src'),
    'lucide-react': path.join(root, 'preview/shims/lucide-react.tsx'),
    'framer-motion': path.join(root, 'preview/shims/framer-motion.tsx'),
    'recharts': path.join(root, 'preview/shims/recharts.tsx'),
  },
  nodePaths: process.env.FORMAI_NODE_MODULES ? [process.env.FORMAI_NODE_MODULES] : [],
  logLevel: 'warning',
});

// Tailwind v4: compile globals.css against class candidates found in the source.
const files = [];
const walk = d => readdirSync(d).forEach(f => { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(p) && files.push(p); });
walk(path.join(root, 'src')); walk(path.join(root, 'preview'));
const candidates = new Set(files.flatMap(f => readFileSync(f, 'utf8').split(/[\s"'`{}]+/)).filter(Boolean));
const twDir = path.dirname(require.resolve('tailwindcss/package.json'));
const compiler = await tw.compile(readFileSync(path.join(root, 'src/app/globals.css'), 'utf8'), {
  base: root,
  loadStylesheet: async (id, base) => {
    const file = id === 'tailwindcss' ? path.join(twDir, 'index.css') : id.startsWith('tailwindcss/') ? path.join(twDir, id.slice(12)) : path.resolve(base, id);
    return { content: readFileSync(file, 'utf8'), base: path.dirname(file), path: file };
  },
});
const css = compiler.build([...candidates]) + `
.fm-in{animation:fmIn .3s cubic-bezier(.2,.8,.2,1) backwards}@keyframes fmIn{from{opacity:0;transform:translateY(8px)}}`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0a0a0a"><title>Physics BF</title>
<meta name="claude:search" content="Physics BF is a dark, lime-accented mobile fitness app preview: an AI personal trainer that builds a personalised multi-week workout program from onboarding answers. Users train in a guided workout mode with animated exercise demos, rest timers and exercise swaps, chat with a coach, and track progress charts. Works like a gym training app or workout planner.">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow-condensed@5/600.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow-condensed@5/700.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/inter@5/400.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/inter@5/500.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/inter@5/600.css">
<style>${css}</style></head>
<body><div id="root"></div><script>${js.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script></body></html>`;
writeFileSync(out, html);
console.log(`preview written: ${out} (${(html.length / 1024).toFixed(0)} KB)`);
