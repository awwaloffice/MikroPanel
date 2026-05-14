/**
 * Socket.IO Service
 * Realtime connection manager
 */
import { io } from 'socket.io-client';

let socket = null;

export const connectSocket = (token) => {
  if (socket?.connected) return socket;

  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 2000,
    reconnectionAttempts: 10,
  });

  socket.on('connect', () => console.log('Socket connected:', socket.id));
  socket.on('disconnect', (reason) => console.log('Socket disconnected:', reason));
  socket.on('connect_error', (err) => console.error('Socket error:', err.message));

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export const subscribeRouter = (routerId) => {
  socket?.emit('subscribe:router', routerId);
};

export const unsubscribeRouter = (routerId) => {
  socket?.emit('unsubscribe:router', routerId);
};

export default { connectSocket, getSocket, disconnectSocket, subscribeRouter, unsubscribeRouter };
