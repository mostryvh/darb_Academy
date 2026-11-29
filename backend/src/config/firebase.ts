import admin from 'firebase-admin';
import { env, isFirebaseConfigured } from './env';

let firebaseInitialized = false;

export function initFirebase(): boolean {
  if (firebaseInitialized || admin.apps.length > 0) {
    firebaseInitialized = true;
    return true;
  }

  if (!isFirebaseConfigured()) {
    console.info('🔔 Firebase Admin SDK credentials not set — running in dev fallback mode (no FCM push).');
    return false;
  }

  const privateKey = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');

  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey
    })
  });

  firebaseInitialized = true;
  console.info('✅ Firebase Admin SDK initialized.');
  return true;
}

export interface PushNotificationInput {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export async function sendPushNotification(
  input: PushNotificationInput
): Promise<{ sent: boolean; mode: 'fcm' | 'fallback' }> {
  if (!initFirebase()) {
    console.info(`🔔 [DEV FCM FALLBACK] Token: ${input.token.slice(0, 12)}... | ${input.title}: ${input.body}`);
    return { sent: false, mode: 'fallback' };
  }

  await admin.messaging().send({
    token: input.token,
    notification: {
      title: input.title,
      body: input.body
    },
    data: input.data
  });

  return { sent: true, mode: 'fcm' };
}

export async function sendMulticastPush(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<{ successCount: number; failureCount: number; mode: 'fcm' | 'fallback' }> {
  const cleanTokens = tokens.map((token) => token.trim()).filter(Boolean);
  if (cleanTokens.length === 0) {
    return { successCount: 0, failureCount: 0, mode: 'fallback' };
  }

  if (!initFirebase()) {
    console.info(`🔔 [DEV FCM MULTICAST FALLBACK] Recipients: ${cleanTokens.length} | ${title}: ${body}`);
    return { successCount: 0, failureCount: 0, mode: 'fallback' };
  }

  const response = await admin.messaging().sendEachForMulticast({
    tokens: cleanTokens,
    notification: { title, body },
    data
  });

  return {
    successCount: response.successCount,
    failureCount: response.failureCount,
    mode: 'fcm'
  };
}
