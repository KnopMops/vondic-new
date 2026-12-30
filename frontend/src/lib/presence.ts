import { getActiveAccount } from './accounts';
import { WS_URL } from './config';

/**
 * Global presence WebSocket keeper for non-/web pages (/, /settings, /setup, /oauth/authorize)
 * so the user appears "Online" on ANY Vondic page, not only inside /web.
 */
let globalPresenceWs: WebSocket | null = null;
let globalPresenceUser = '';
let reconnectTimer: number | null = null;
let activeEnabled = false;

export function syncGlobalPresence(isWebAppPage: boolean): void {
  const acc = getActiveAccount();

  // On /web, WebAppPage maintains its own full WebSocket connection -> close auxiliary socket
  if (isWebAppPage || !acc?.username) {
    activeEnabled = false;
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (globalPresenceWs) {
      try {
        globalPresenceWs.close();
      } catch {
        // ignore
      }
      globalPresenceWs = null;
      globalPresenceUser = '';
    }
    return;
  }

  activeEnabled = true;
  if (
    globalPresenceWs &&
    globalPresenceUser === acc.username &&
    (globalPresenceWs.readyState === WebSocket.OPEN || globalPresenceWs.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  if (globalPresenceWs) {
    try {
      globalPresenceWs.close();
    } catch {
      // ignore
    }
    globalPresenceWs = null;
  }

  globalPresenceUser = acc.username;
  const connect = () => {
    if (!activeEnabled) return;
    const current = getActiveAccount();
    if (!current?.username) return;
    try {
      const sep = WS_URL.includes('?') ? '&' : '?';
      const ws = new WebSocket(`${WS_URL}${sep}user=${encodeURIComponent(current.username)}`);
      globalPresenceWs = ws;
      ws.onclose = () => {
        if (globalPresenceWs === ws) globalPresenceWs = null;
        if (activeEnabled) {
          reconnectTimer = window.setTimeout(connect, 4000);
        }
      };
      ws.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      if (activeEnabled) {
        reconnectTimer = window.setTimeout(connect, 5000);
      }
    }
  };

  connect();
}
