import http from 'http';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createDatabase, DbContext } from './db/database';
import { createApiRouter } from './routes/api';

export interface ServerBundle {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  dbCtx: DbContext;
}

export async function createHospitalServer(options?: {
  dbFilePath?: string | null;
  uploadsDir?: string;
}): Promise<ServerBundle> {
  const dbCtx = await createDatabase(options);
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH'] },
  });

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.use('/api', createApiRouter(dbCtx, io));

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(400).json({ error: err.message || 'Ошибка сервера' });
  });

  io.on('connection', (socket) => {
    socket.on('disconnect', () => {
      // client disconnected
    });
  });

  return { app, httpServer, io, dbCtx };
}
