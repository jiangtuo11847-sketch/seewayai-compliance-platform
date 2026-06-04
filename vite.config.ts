import path from 'path';
import { defineConfig } from '@lark-apaas/fullstack-vite-preset';

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      '/spark': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      '/app': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 2200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/echarts') || id.includes('/zrender') || id.includes('/echarts-for-react')) {
            return 'charts';
          }
          if (id.includes('/antd') || id.includes('/@ant-design') || id.includes('/rc-')) {
            return 'antd';
          }
          if (id.includes('/@tiptap') || id.includes('/prosemirror') || id.includes('/shiki')) {
            return 'editor';
          }
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'client/src'),
    },
  },
});
