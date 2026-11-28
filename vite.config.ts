import { defineConfig } from 'vite';

// GitHub Pages serves the site from /detour/. Override with VITE_BASE=/ for a root domain.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/detour/',
});
