import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DELETE_CONFIRMATION } from "@/features/settings/constants";
import { deleteUserAccountById } from "@/features/settings/deleteUserAccount";

/**
 * Bearer-authenticated account deletion endpoint for mobile clients (e.g. Flutter).
 * Shares `deleteUserAccountById` with the web `deleteAccount` Server Action.
 */
export async function DELETE(request: NextRequest) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  if (!token) {
    return NextResponse.json({ error: "Missing authorization token." }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const {
      data: { user },
      error: authError,
    } = await admin.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const rawConfirmation =
      body && typeof body === "object"
        ? (body as Record<string, unknown>).confirmation
        : undefined;
    const confirmation = typeof rawConfirmation === "string" ? rawConfirmation.trim() : "";

    if (confirmation !== DELETE_CONFIRMATION) {
      return NextResponse.json(
        { error: `Type ${DELETE_CONFIRMATION} to confirm.` },
        { status: 400 },
      );
    }

    const result = await deleteUserAccountById(user.id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/account] unexpected error:", error);
    return NextResponse.json(
      { error: "Couldn't delete your account. Try again or contact us." },
      { status: 500 },
    );
  }
}
