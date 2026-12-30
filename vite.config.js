import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { staticRoutePages } from './scripts/static-route-pages.mjs';

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), staticRoutePages()],
  preview: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('react-dom') ||
            id.includes('react-router-dom') ||
            /[/\\]node_modules[/\\]react[/\\]/.test(id)
          ) {
            return 'react-vendor';
          }
          if (id.includes('recharts') || id.includes('d3-')) {
            return 'charts';
          }
          if (id.includes('framer-motion')) {
            return 'motion';
          }
          if (id.includes('lucide-react')) {
            return 'icons';
          }
          if (
            id.includes('antd') ||
            id.includes('@ant-design') ||
            id.includes('rc-')
          ) {
            return 'antd-vendor';
          }
          if (
            id.includes('react-markdown') ||
            id.includes('remark-') ||
            id.includes('rehype-') ||
            id.includes('highlight.js') ||
            id.includes('katex') ||
            id.includes('micromark') ||
            id.includes('mdast') ||
            id.includes('hast') ||
            id.includes('unist')
          ) {
            return 'markdown-vendor';
          }
        },
      },
    },
  },
});
