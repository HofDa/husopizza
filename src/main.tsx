import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { installAudioUnlock } from './utils/notifications';
import './styles/app.css';

// Register PWA Service Worker with automatic silent updates
registerSW({ immediate: true });
installAudioUnlock();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
