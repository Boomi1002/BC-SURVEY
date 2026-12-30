import { connectDatabase } from '../config/db.js';
import { ensureInitialSeed } from '../services/seedService.js';

async function run() {
  await connectDatabase();
  await ensureInitialSeed();
  console.log('Seed completed successfully.');
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
