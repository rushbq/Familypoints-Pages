import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { startVersionMonitor } from './services/versionService';

// 頁面是延遲載入的分割檔，部署後舊檔名就從 gh-pages 消失了。還開著舊版的分頁
// 點進陀螺、花園或設定時會抓不到檔案，這時重新整理一次換成新版。
// 用 sessionStorage 記時間，避免檔案真的壞掉時無限重新整理。
const CHUNK_RELOAD_KEY = 'family-points-chunk-reload';
window.addEventListener('vite:preloadError', (event) => {
  let lastReload = 0;
  try {
    lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
  } catch {
    // 讀不到就當作沒重新整理過
  }
  if (Date.now() - lastReload < 10_000) return;
  event.preventDefault();
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, Date.now().toString());
  } catch {
    // 寫不進去也照樣重新整理
  }
  window.location.reload();
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

startVersionMonitor();
