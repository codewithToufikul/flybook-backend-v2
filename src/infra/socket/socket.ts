import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../../config/env";
import { logger } from "../../config/logger";

/**
 * Socket.IO ভিত্তি — Phase 1-এ শুধু server attach।
 * Auth handshake, chat/call event Phase 5-এ আসবে।
 * একাধিক instance হলে Redis adapter যোগ হবে।
 */
export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGINS, credentials: true },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket) => {
    logger.debug({ socketId: socket.id }, "Socket connected (Phase 1 skeleton)");
    socket.on("disconnect", () => {
      logger.debug({ socketId: socket.id }, "Socket disconnected");
    });
  });

  return io;
}
