import express from 'express';
import { makeProgressRouter } from './routes/progress.js';
import { MemoryStore } from './store/memoryStore.js';

/**
 * Builds the Express app. The store is injected so tests can pass a fresh
 * MemoryStore (and a future DbStore could be passed in production) — A6.
 */
export function createApp(store = new MemoryStore()) {
  const app = express();

  // Parse JSON, but turn a malformed body into a clean 400 (A5) instead of
  // letting express throw a 500 / HTML error page.
  app.use((req, res, next) => {
    express.json()(req, res, (err) => {
      if (err) return res.status(400).json({ error: 'malformed_json' });
      next();
    });
  });

  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.use('/', makeProgressRouter(store));

  // Unknown route -> 404 JSON (keeps the contract consistent).
  app.use((_req, res) => res.status(404).json({ error: 'not_found' }));

  return app;
}
