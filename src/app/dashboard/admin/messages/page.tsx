import { requireAdminPage } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AdminMessagesClient,
  type ContactMessageRow,
} from "@/features/admin/messages/components/AdminMessagesClient";

export default async function AdminMessagesPage() {
  await requireAdminPage();
  const admin = createAdminClient();

  const { data } = await admin
    .from("contact_messages")
    .select("id, name, email, phone, message, created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  return <AdminMessagesClient initialMessages={(data ?? []) as ContactMessageRow[]} />;
}
