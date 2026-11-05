import type { SupabaseClient } from "@supabase/supabase-js";

export type EditorialNotificationType =
  | "conference"
  | "decision"
  | "mission"
  | "task"
  | "publication"
  | "system";

export async function notifyUsers(
  client: SupabaseClient,
  userIds: readonly string[],
  actorId: string,
  type: EditorialNotificationType,
  entityType: EditorialNotificationType | "event",
  entityId: string,
  title: string,
  message: string,
) {
  const recipients = Array.from(new Set(userIds)).filter((userId) => userId && userId !== actorId);
  if (!recipients.length) return;
  await client.from("editorial_notifications").insert(
    recipients.map((userId) => ({
      user_id: userId,
      notification_type: type,
      entity_type: entityType,
      entity_id: entityId,
      title: title.slice(0, 180),
      message: message.slice(0, 1000),
      created_by: actorId,
    })),
  );
}
