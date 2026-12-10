import path from 'path';
import { readFileSync } from 'fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const buildVersion = new Date().toISOString();
const serviceWorkerTemplate = readFileSync(path.resolve(__dirname, 'service-worker.js'), 'utf8');

export default defineConfig({
  // GitHub Pages 部署設定（倉庫名：Familypoints-Pages）
  base: '/Familypoints-Pages/',
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [
    react(),
    {
      name: 'emit-app-version',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ version: buildVersion }),
        });
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: serviceWorkerTemplate.replaceAll('__APP_BUILD_VERSION__', buildVersion),
        });
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        // 第三方套件拆成獨立的檔案：它們很少變，每次部署只有自己的程式碼換檔名，
        // 手機上的 Firebase、React 快取可以一直沿用。
        // Firestore 單獨一包，因為光它就比其他 Firebase 模組加起來還大。
        // 注意 `firebase/firestore` 這個轉出口也要跟 Firestore 同一包：放在另一包的話，
        // 兩包會互相 import，正式版一載入就丟「Cannot access before initialization」。
        manualChunks(id) {
          // Rollup 的 CommonJS 共用小工具：React 一定會用到，放 React 那包，免得載 React 還得連帶下載 Dexie
          if (id.includes('commonjsHelpers')) return 'vendor-react';
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (/node_modules\/(@firebase\/(firestore|webchannel-wrapper)|firebase\/firestore)\//.test(id)) return 'vendor-firestore';
          if (/node_modules\/(@firebase|firebase)\//.test(id)) return 'vendor-firebase';
          if (/node_modules\/(dexie|dexie-react-hooks)\//.test(id)) return 'vendor-dexie';
          return undefined;
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
