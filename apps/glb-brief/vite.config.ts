import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // served from mint-v3 at /tools/glb-brief/ (scripts/build-site.mjs copies dist/ there)
  base: '/tools/glb-brief/',
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
