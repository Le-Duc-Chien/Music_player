import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';

const PORT = Number(process.env.LOCAL_PG_PORT ?? 5433);
const DB_NAME = process.env.LOCAL_PG_DB ?? 'mymusic';
const DATA_DIR = path.resolve(process.cwd(), '.pgdata');

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'postgres',
    port: PORT,
    persistent: true,
    initdbFlags: ['-E', 'UTF8', '--no-locale'],
  });

  if (!fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.log(`[local-postgres] Initializing PostgreSQL cluster in ${DATA_DIR}...`);
    await pg.initialise();
  }

  console.log(`[local-postgres] Starting PostgreSQL on 127.0.0.1:${PORT}...`);
  await pg.start();

  try {
    await pg.createDatabase(DB_NAME);
    console.log(`[local-postgres] Created database "${DB_NAME}".`);
  } catch {
    console.log(`[local-postgres] Database "${DB_NAME}" already exists.`);
  }

  console.log(
    `[local-postgres] Ready! DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:${PORT}/${DB_NAME}?schema=public`
  );

  const shutdown = async () => {
    console.log('\n[local-postgres] Stopping PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[local-postgres] Failed:', err);
  process.exit(1);
});
