import { NextResponse } from "next/server";
import { getMemoryStore, requireApiUser, safeApiErrorMessage } from "@/lib/db";
import {
  clearNotificationReads,
  markNotificationsRead,
  NotificationIdsSchema,
} from "@/lib/notification-reads";

/** Marks reminders as read for the account, whatever the device. */
export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    const { ids } = NotificationIdsSchema.parse(await request.json());
    if (auth.isDb) {
      await markNotificationsRead(auth.user.id, ids);
    } else {
      const store = getMemoryStore();
      store.readNotificationIds = [...new Set([...store.readNotificationIds, ...ids])];
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Impossible de marquer ce rappel comme lu.") },
      { status: 400 }
    );
  }
}

/** Shows every reminder again. */
export async function DELETE() {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    if (auth.isDb) await clearNotificationReads(auth.user.id);
    else getMemoryStore().readNotificationIds = [];
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: safeApiErrorMessage(err, "Impossible de réafficher les rappels.") },
      { status: 400 }
    );
  }
}
