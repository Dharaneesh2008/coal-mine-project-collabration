const { Server } = require('socket.io');

let io = null;

function initSocket(httpServer) {
  const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  io = new Server(httpServer, {
    cors: {
      origin: [allowedOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);
    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

function getIO() {
  return io;
}

function emitEvent(eventName, payload) {
  if (io) {
    io.emit(eventName, payload);
  }
}

module.exports = { initSocket, getIO, emitEvent };
