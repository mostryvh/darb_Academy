import http from 'http';
import { app } from './app';
import { env } from './config/env';
import { checkDatabaseConnection, closeDatabasePool, ensureSchemaUpdates } from './config/db';
import { initFirebase } from './config/firebase';
import { cleanupExpiredProcessedRequests } from './modules/requests/requests.service';

let server: http.Server | null = null;
let cleanupTimer: NodeJS.Timeout | null = null;
const REQUEST_CLEANUP_INTERVAL_MS = 12 * 60 * 60 * 1000;

async function bootstrap(): Promise<void> {
  const dbHealth = await checkDatabaseConnection();
  if (!dbHealth.ok) {
    console.error('❌ Failed to connect to PostgreSQL:', dbHealth.error);
    process.exit(1);
  }

  await ensureSchemaUpdates();
  const prunedCount = await cleanupExpiredProcessedRequests();
  if (prunedCount > 0) {
    console.info(`🧹 Cleaned up ${prunedCount} processed teacher request(s) older than 30 days.`);
  }
  cleanupTimer = setInterval(() => {
    void cleanupExpiredProcessedRequests().catch((err: unknown) => {
      console.error('⚠️ Non-fatal request cleanup error:', err);
    });
  }, REQUEST_CLEANUP_INTERVAL_MS);
  cleanupTimer.unref();

  console.info(`✅ PostgreSQL connected (${dbHealth.latencyMs}ms).`);
  initFirebase();

  server = app.listen(env.PORT, '0.0.0.0', () => {
    console.info(`🚀 Darb Academy API running on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });
}

async function shutdown(signal: string): Promise<void> {
  console.info(`\n⏳ Received ${signal}. Shutting down gracefully...`);
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
  if (server) {
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
    });
  }
  await closeDatabasePool();
  console.info('👋 Server and database pool closed.');
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

bootstrap().catch((error: unknown) => {
  console.error('❌ Fatal startup error:', error);
  process.exit(1);
});
