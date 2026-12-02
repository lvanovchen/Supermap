import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import SuperMapLoadSDKVitePlugin from '@supermapgis/vite-plugin-loadsdk'

export default defineConfig({
  base: './',
  plugins: [vue(), SuperMapLoadSDKVitePlugin({ target: 'clientx' })],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2020',
  },
})
