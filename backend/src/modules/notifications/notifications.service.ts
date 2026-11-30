import { query } from '../../config/db';
import { sendMulticastPush, sendPushNotification } from '../../config/firebase';
import { AppError } from '../../middlewares/errorHandler';
import { ListNotificationsQuery } from './notifications.validation';

export interface NotificationRow {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  reference_id: string | null;
  is_read: boolean;
  created_at: Date;
}

export interface DispatchNotificationInput {
  userId: string;
  title: string;
  body: string;
  type: string;
  referenceId?: string | number | null;
}

export async function dispatchNotification(
  input: DispatchNotificationInput
): Promise<NotificationRow> {
  const refStr =
    input.referenceId !== undefined && input.referenceId !== null
      ? String(input.referenceId)
      : null;

  const inserted = await query<NotificationRow>(
    `INSERT INTO notifications (user_id, title, body, type, reference_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, title, body, type, reference_id, is_read, created_at`,
    [input.userId, input.title, input.body, input.type, refStr]
  );

  try {
    const tokenRes = await query<{ fcm_token: string | null }>(
      `SELECT fcm_token FROM users WHERE id = $1 LIMIT 1`,
      [input.userId]
    );
    const fcmToken = tokenRes.rows[0]?.fcm_token;
    if (fcmToken) {
      await sendPushNotification({
        token: fcmToken,
        title: input.title,
        body: input.body,
        data: {
          type: input.type,
          ...(refStr ? { reference_id: refStr } : {})
        }
      });
    }
  } catch (error) {
    console.error('⚠️ Non-fatal FCM push error:', error);
  }

  return inserted.rows[0];
}

export async function dispatchBulkNotifications(
  userIds: readonly string[],
  payload: Omit<DispatchNotificationInput, 'userId'>
): Promise<number> {
  const uniqueIds = Array.from(new Set(userIds)).filter(Boolean);
  if (uniqueIds.length === 0) {
    return 0;
  }

  const refStr =
    payload.referenceId !== undefined && payload.referenceId !== null
      ? String(payload.referenceId)
      : null;

  await query(
    `INSERT INTO notifications (user_id, title, body, type, reference_id)
     SELECT unnest($1::uuid[]), $2, $3, $4, $5`,
    [uniqueIds, payload.title, payload.body, payload.type, refStr]
  );

  try {
    const tokensRes = await query<{ fcm_token: string }>(
      `SELECT fcm_token FROM users
       WHERE id = ANY($1::uuid[])
         AND fcm_token IS NOT NULL
         AND LENGTH(TRIM(fcm_token)) > 0`,
      [uniqueIds]
    );
    const tokens = tokensRes.rows.map((r) => r.fcm_token);
    if (tokens.length > 0) {
      await sendMulticastPush(tokens, payload.title, payload.body, {
        type: payload.type,
        ...(refStr ? { reference_id: refStr } : {})
      });
    }
  } catch (error) {
    console.error('⚠️ Non-fatal FCM multicast push error:', error);
  }

  return uniqueIds.length;
}

export async function listUserNotifications(
  userId: string,
  filters: ListNotificationsQuery
): Promise<{ notifications: NotificationRow[]; unread_count: number }> {
  const conditions = ['user_id = $1'];
  const params: unknown[] = [userId];

  if (filters.unreadOnly) {
    conditions.push('is_read = FALSE');
  }

  params.push(filters.limit);
  const limitParam = `$${params.length}`;

  const [listResult, countResult] = await Promise.all([
    query<NotificationRow>(
      `SELECT id, user_id, title, body, type, reference_id, is_read, created_at
       FROM notifications
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT ${limitParam}`,
      params
    ),
    query<{ unread_count: string }>(
      `SELECT COUNT(*)::text AS unread_count
       FROM notifications
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    )
  ]);

  return {
    notifications: listResult.rows,
    unread_count: Number(countResult.rows[0]?.unread_count ?? '0')
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  const result = await query<{ unread_count: string }>(
    `SELECT COUNT(*)::text AS unread_count
     FROM notifications
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return Number(result.rows[0]?.unread_count ?? '0');
}

export async function markAsRead(userId: string, notificationId: number): Promise<NotificationRow> {
  const result = await query<NotificationRow>(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, title, body, type, reference_id, is_read, created_at`,
    [notificationId, userId]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'الإشعار غير موجود.');
  }

  return result.rows[0];
}

export async function markAllAsRead(userId: string): Promise<number> {
  const result = await query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return result.rowCount ?? 0;
}

export async function deleteNotification(userId: string, notificationId: number): Promise<void> {
  const result = await query(
    `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
    [notificationId, userId]
  );
  if ((result.rowCount ?? 0) === 0) {
    throw new AppError(404, 'الإشعار غير موجود.');
  }
}

export async function clearAllNotifications(userId: string): Promise<number> {
  const result = await query(
    `DELETE FROM notifications WHERE user_id = $1`,
    [userId]
  );
  return result.rowCount ?? 0;
}
