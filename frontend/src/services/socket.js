import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

let socketInstance = null;

export function getSocket() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('minetwin_token') : null;
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: Boolean(token),
      reconnection: true,
      reconnectionDelay: 1500,
      transports: ['websocket', 'polling'],
      auth: { token: token || '' },
    });
  } else {
    socketInstance.auth = { token: token || '' };
    if (token && !socketInstance.connected) {
      socketInstance.connect();
    }
  }
  return socketInstance;
}

export function reconnectSocketWithToken() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  return getSocket();
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
