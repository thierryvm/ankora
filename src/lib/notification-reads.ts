import { z } from "zod";
import { getPool } from "./db";

/** Enough for years of reminders; the oldest ones are forgotten first. */
const MAX_READS_PER_USER = 1000;

export const NotificationIdsSchema = z.object({
  ids: z
    .array(z.string().regex(/^notif-[a-zA-Z0-9-]{1,120}$/, "Rappel invalide."))
    .min(1)
    .max(MAX_READS_PER_USER),
});

export async function markNotificationsRead(userId: string, ids: string[]): Promise<void> {
  await getPool().query(
    `INSERT INTO notification_reads (user_id, notification_id)
     SELECT $1, id FROM unnest($2::text[]) AS id
     ON CONFLICT (user_id, notification_id) DO NOTHING`,
    [userId, ids]
  );
  await getPool().query(
    `DELETE FROM notification_reads
     WHERE user_id = $1 AND notification_id IN (
       SELECT notification_id FROM notification_reads
       WHERE user_id = $1 ORDER BY read_at DESC, notification_id OFFSET $2
     )`,
    [userId, MAX_READS_PER_USER]
  );
}

export async function clearNotificationReads(userId: string): Promise<void> {
  await getPool().query("DELETE FROM notification_reads WHERE user_id = $1", [userId]);
}
