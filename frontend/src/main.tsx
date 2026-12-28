import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { installVondicApiGate } from './lib/security';
import { registerVondicPwa } from './lib/notifications';

installVondicApiGate();
registerVondicPwa();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
