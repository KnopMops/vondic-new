const API_BASE = 'http://127.0.0.1:8080';

async function rpcPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function rpcPut<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function rpcGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  return res.json();
}

// Typed tRPC-style procedure client
export const trpc = {
  chats: {
    list: { query: (token: string) => rpcGet<any[]>(`/api/chats?token=${encodeURIComponent(token)}`) },
    create: { mutate: (input: { token: string; title: string; is_group: string }) => rpcPost<any>('/api/chats', input) },
    messages: { query: (chatId: string) => rpcGet<any[]>(`/api/chats/messages?chat_id=${encodeURIComponent(chatId)}`) },
    send: { mutate: (input: { token: string; chat_id: string; text: string }) => rpcPost<any>('/api/chats/messages', input) },
  },
  channels: {
    list: { query: () => rpcGet<any[]>('/api/channels') },
    create: { mutate: (input: { token: string; slug: string; title: string; description: string }) => rpcPost<any>('/api/channels', input) },
    subscribe: { mutate: (input: { token: string; slug: string }) => rpcPost<any>('/api/channels/subscribe', input) },
    publish: { mutate: (input: { token: string; slug: string; text: string }) => rpcPost<any>('/api/channels/posts', input) },
    posts: { query: (slug: string) => rpcGet<any[]>(`/api/channels/posts?slug=${encodeURIComponent(slug)}`) },
  },
  calls: {
    list: { query: () => rpcGet<any[]>('/api/calls') },
    create: { mutate: (input: { token: string; title: string }) => rpcPost<any>('/api/calls/create', input) },
    join: { mutate: (input: { token: string; room_id: string }) => rpcPost<any>('/api/calls/join', input) },
    leave: { mutate: (input: { token: string; room_id: string }) => rpcPost<any>('/api/calls/leave', input) },
  },
  users: {
    me: { query: (token: string) => rpcGet<any>(`/api/users/me?token=${encodeURIComponent(token)}`) },
    setup: { mutate: (input: Record<string, string>) => rpcPut<any>('/api/users/setup', input) },
  },
  auth: {
    send2fa: { mutate: (input: { token: string; email: string }) => rpcPost<any>('/api/auth/2fa/send', input) },
    verify2fa: { mutate: (input: { token: string; code: string }) => rpcPost<any>('/api/auth/2fa/verify', input) },
    logout: { mutate: (input: { token: string }) => rpcPost<any>('/api/auth/logout', input) },
  },
};

// GraphQL client for Vondic /graphql endpoint
export async function gqlQuery<T = any>(query: string): Promise<{ data?: T }> {
  return rpcPost('/graphql', { query });
}
