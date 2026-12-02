import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { handleChatRequest } from './api/_chatCore.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '16mb' }));

  // Keep the secret instructions file strictly inaccessible over HTTP
  app.use('/assets/aistudio', (_req: Request, res: Response) => {
    res.status(403).json({ error: 'Forbidden' });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: 'Lerat 1 Flash' });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    await handleChatRequest(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lerat 1 Flash server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
