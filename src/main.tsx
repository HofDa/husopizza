import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { installAudioUnlock } from './utils/notifications';
import { initPwa } from './utils/pwa';
import './styles/app.css';

// Register the PWA service worker (updates are offered via an in-app prompt)
initPwa();
installAudioUnlock();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
