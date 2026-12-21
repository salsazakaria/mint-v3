import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // served from mint-v3 at /tools/glb-diff/ (scripts/build-site.mjs copies dist/ there)
  base: '/tools/glb-diff/',
  plugins: [react(), tailwindcss()],
})
