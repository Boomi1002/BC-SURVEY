import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { ensureInitialSeed } from './services/seedService.js';
import { ensureStorageDirs } from './services/storageService.js';
import { createApp } from './app.js';

async function start() {
  await ensureStorageDirs();
  await connectDatabase();
  await ensureInitialSeed();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`STU-SURVEY API server running on http://127.0.0.1:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
