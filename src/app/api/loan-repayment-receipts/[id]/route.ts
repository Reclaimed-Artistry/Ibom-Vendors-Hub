import { getCurrentUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Serve one borrower's uploaded loan repayment receipt.
 *
 * Visible to the borrower who uploaded it, the loan officer assigned to that
 * loan, and super administrators — nobody else. Holding an admin role is
 * deliberately not enough on its own, matching who is allowed to confirm the
 * payment: a receipt is a financial document about one borrower's debt, so it
 * belongs to the people responsible for that loan.
 *
 * Unauthorised and missing are both answered 404, so the route cannot be used to
 * discover which repayment ids exist.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in required", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });

  const row = await systemDb.maybeOne<{
    receipt_data: string | null;
    receipt_type: string | null;
    user_id: string | null;
    agent_assigned: string | null;
  }>(
    `select r.receipt_data, r.receipt_type, l.user_id, l.agent_assigned
       from loan_repayments r
       join loan_applications l on l.id = r.loan_application_id
      where r.id = $1 and r.method = 'bank_transfer'`,
    [id],
  );
  if (!row?.receipt_data || !row.receipt_type) return new Response("Not found", { status: 404 });

  const assigned = (row.agent_assigned ?? "").trim().toLowerCase();
  const isAssignedOfficer = assigned.length > 0 && assigned === (user.email ?? "").trim().toLowerCase();
  const allowed = user.id === row.user_id || user.role === "super_admin" || isAssignedOfficer;
  if (!allowed) return new Response("Not found", { status: 404 });

  const extension =
    row.receipt_type === "application/pdf" ? "pdf" : row.receipt_type === "image/png" ? "png" : "jpg";
  return new Response(new Uint8Array(Buffer.from(row.receipt_data, "base64")), {
    headers: {
      "Content-Type": row.receipt_type,
      "Content-Disposition": `attachment; filename="loan-repayment-receipt.${extension}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
