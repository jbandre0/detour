import { defineConfig } from 'vite';
import { offlinePlugin } from './scripts/swPlugin.mjs';

// GitHub Pages serves a project site from /<repo name>/. The default below matches the repo (wayfarer):
// if the repo is renamed again, change it here (or build with VITE_BASE=/new-name/).
// Override with VITE_BASE=/ for a root domain.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/wayfarer/',
  plugins: [offlinePlugin()], // writes dist/sw.js: the app opens offline
});
