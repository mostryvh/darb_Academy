import fs from 'fs';
import path from 'path';
import { query } from '../../config/db';
import { AuthenticatedUser, UserRole } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import { dispatchBulkNotifications } from '../notifications/notifications.service';
import {
  CreateAnnouncementInput,
  ListAnnouncementsQuery
} from './announcements.validation';

export type AudienceType = 'All' | 'Students' | 'Teachers' | 'Supervisors';

export interface AnnouncementAttachment {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface AnnouncementRow {
  id: number;
  title: string;
  content: string;
  target_audience: AudienceType;
  attachment_url: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  created_by: string;
  author_name: string;
  created_at: Date;
}

function getAudienceForRole(role: UserRole): AudienceType | null {
  switch (role) {
    case 'Student':
      return 'Students';
    case 'Teacher':
      return 'Teachers';
    case 'Supervisor':
      return 'Supervisors';
    default:
      return null;
  }
}

function getTargetRoleForAudience(audience: AudienceType): UserRole | null {
  switch (audience) {
    case 'Students':
      return 'Student';
    case 'Teachers':
      return 'Teacher';
    case 'Supervisors':
      return 'Supervisor';
    default:
      return null;
  }
}

export async function listAnnouncements(
  actor: AuthenticatedUser,
  filters: ListAnnouncementsQuery
): Promise<AnnouncementRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role !== 'SuperAdmin') {
    const roleAudience = getAudienceForRole(actor.role);
    if (roleAudience) {
      params.push(roleAudience);
      conditions.push(`a.target_audience IN ('All', $${params.length})`);
    } else {
      conditions.push(`a.target_audience = 'All'`);
    }
  } else if (filters.target_audience) {
    params.push(filters.target_audience);
    conditions.push(`a.target_audience = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query<AnnouncementRow>(
    `SELECT a.id, a.title, a.content, a.target_audience,
            a.attachment_url, a.attachment_name, a.attachment_mime, a.attachment_size,
            a.created_by, u.full_name AS author_name, a.created_at
     FROM announcements a
     INNER JOIN users u ON u.id = a.created_by
     ${whereClause}
     ORDER BY a.created_at DESC`,
    params
  );

  return result.rows;
}

export async function createAnnouncement(
  actor: AuthenticatedUser,
  input: CreateAnnouncementInput,
  attachment?: AnnouncementAttachment | null
): Promise<{ announcement: AnnouncementRow; notified_users_count: number }> {
  const inserted = await query<{ id: number }>(
    `INSERT INTO announcements (
       title, content, target_audience,
       attachment_url, attachment_name, attachment_mime, attachment_size,
       created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      input.title,
      input.content,
      input.target_audience,
      attachment?.url ?? null,
      attachment?.name ?? null,
      attachment?.mime ?? null,
      attachment?.size ?? null,
      actor.id
    ]
  );

  const announcementId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'ANNOUNCEMENT_CREATED',
    targetTable: 'announcements',
    targetId: String(announcementId),
    details: {
      title: input.title,
      target_audience: input.target_audience,
      has_attachment: Boolean(attachment)
    }
  });

  const targetRole = getTargetRoleForAudience(input.target_audience);
  const recipientsResult = targetRole
    ? await query<{ id: string }>(
        `SELECT id FROM users WHERE status = 'Approved' AND role = $1 AND id <> $2`,
        [targetRole, actor.id]
      )
    : await query<{ id: string }>(
        `SELECT id FROM users WHERE status = 'Approved' AND id <> $1`,
        [actor.id]
      );

  const recipientIds = recipientsResult.rows.map((r) => r.id);
  const notifiedCount = await dispatchBulkNotifications(recipientIds, {
    title: `إعلان جديد: ${input.title}`,
    body: input.content.slice(0, 140),
    type: 'Announcement',
    referenceId: announcementId
  });

  const fullRow = await query<AnnouncementRow>(
    `SELECT a.id, a.title, a.content, a.target_audience,
            a.attachment_url, a.attachment_name, a.attachment_mime, a.attachment_size,
            a.created_by, u.full_name AS author_name, a.created_at
     FROM announcements a
     INNER JOIN users u ON u.id = a.created_by
     WHERE a.id = $1
     LIMIT 1`,
    [announcementId]
  );

  return {
    announcement: fullRow.rows[0],
    notified_users_count: notifiedCount
  };
}

export async function deleteAnnouncement(
  actor: AuthenticatedUser,
  announcementId: number
): Promise<void> {
  const deleted = await query<{ id: number; title: string; attachment_url: string | null }>(
    `DELETE FROM announcements WHERE id = $1 RETURNING id, title, attachment_url`,
    [announcementId]
  );

  if (deleted.rows.length === 0) {
    throw new AppError(404, 'الإعلان غير موجود.');
  }

  const attachmentUrl = deleted.rows[0].attachment_url;
  if (attachmentUrl && attachmentUrl.startsWith('/uploads/announcements/')) {
    const filePath = path.resolve(
      process.cwd(),
      'uploads/announcements',
      path.basename(attachmentUrl)
    );
    fs.promises.unlink(filePath).catch(() => undefined);
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'ANNOUNCEMENT_DELETED',
    targetTable: 'announcements',
    targetId: String(announcementId),
    details: { title: deleted.rows[0].title }
  });
}
