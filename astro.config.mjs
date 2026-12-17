// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';

const useVercel = process.env.VERCEL === '1';

// https://astro.build/config
export default defineConfig({
  output: 'static',
  adapter: useVercel ? vercel() : node({ mode: 'middleware' }),
  vite: {
    plugins: [tailwindcss()]
  },
  integrations: [react()]
});
