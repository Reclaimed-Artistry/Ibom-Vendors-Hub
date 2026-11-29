import { NextResponse } from "next/server";
import { systemDb } from "@/lib/db";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sendEmail } from "@/lib/email";
import { url } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function advanceDueDate(currentDue: string | null, frequency: string | null): string {
  const base = currentDue ? new Date(currentDue) : new Date();
  const normalized = (frequency ?? "").trim().toLowerCase();
  if (normalized === "weekly") {
    base.setDate(base.getDate() + 7);
  } else if (normalized === "bi-weekly" || normalized === "biweekly") {
    base.setDate(base.getDate() + 14);
  } else if (normalized === "daily") {
    base.setDate(base.getDate() + 1);
  } else {
    base.setMonth(base.getMonth() + 1);
  }
  return base.toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  const body = await request.text();
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const secret = process.env.MONIFY_WEBHOOK_SECRET || process.env.MONIFY_SECRET_KEY;
  const signature = request.headers.get("x-monify-signature") ?? "";

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Monify webhook not configured" }, { status: 503 });
    }
  } else {
    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 401 });
    }
    const expected = createHmac("sha256", secret).update(body).digest("hex");
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  const data = payload as {
    data?: {
      paymentReference?: string;
      amount?: number;
      status?: string;
      paymentStatus?: string;
      paid?: boolean;
    };
  };

  const paymentReference = data.data?.paymentReference?.trim();
  if (!paymentReference) {
    return NextResponse.json({ error: "Missing payment reference" }, { status: 400 });
  }

  const status = String(data.data?.status ?? data.data?.paymentStatus ?? "").trim().toUpperCase();
  if (data.data?.paid !== true && status !== "SUCCESSFUL" && status !== "PAID") {
    return NextResponse.json({ received: true });
  }

  try {
    const repayment = await systemDb.maybeOne<{
      id: string;
      loan_application_id: string;
      amount_due: number;
    }>(
      `select id, loan_application_id, amount_due
         from loan_repayments
        where payment_reference = $1 and status = 'pending'
        limit 1`,
      [paymentReference],
    );

    if (!repayment) {
      return NextResponse.json({ received: true });
    }

    const loan = await systemDb.maybeOne<{
      id: string;
      full_name: string;
      email: string | null;
      amount_paid: number;
      total_repayable: number;
      next_payment_due: string | null;
      repayment_frequency: string | null;
    }>(
      `select l.id, l.full_name, u.email,
              coalesce(l.amount_paid, 0) as amount_paid,
              coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
              l.next_payment_due, l.repayment_frequency
         from loan_applications l
         left join users u on u.id = l.user_id
        where l.id = $1`,
      [repayment.loan_application_id],
    );

    if (!loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 });
    }

    const amountPaid = Number(data.data?.amount ?? repayment.amount_due);
    const newAmountPaid = Number(loan.amount_paid) + amountPaid;
    const totalRepayable = Number(loan.total_repayable);
    const isPaidOff = newAmountPaid >= totalRepayable;
    const newNextDue = isPaidOff ? null : advanceDueDate(loan.next_payment_due, loan.repayment_frequency);

    const updated = await systemDb.maybeOne<{ id: string }>(
      `update loan_repayments
          set status = 'paid', amount_paid = $2, paid_at = now(), updated_at = now()
        where id = $1 and status = 'pending'
        returning id`,
      [repayment.id, amountPaid],
    );
    if (!updated) {
      return NextResponse.json({ received: true });
    }

    await systemDb.execute(
      `update loan_applications
          set amount_paid = $2,
              payment_count = coalesce(payment_count, 0) + 1,
              last_payment_date = current_date,
              next_payment_due = $3,
              loan_paid_off = $4,
              status = $5,
              updated_at = now()
        where id = $1`,
      [
        repayment.loan_application_id,
        newAmountPaid,
        newNextDue,
        isPaidOff,
        isPaidOff ? "repaid" : "disbursed",
      ],
    );

    if (loan.email) {
      await sendEmail({
        to: loan.email,
        template: isPaidOff ? "loan_paid_off" : "loan_payment_recorded",
        dedupeKey: `loan-monify-webhook-${paymentReference}`,
        data: {
          name: loan.full_name,
          subject: isPaidOff ? "Your loan has been fully repaid" : "Loan payment received",
          message: isPaidOff
            ? "Congratulations — you have fully repaid your loan."
            : `Your payment of ${formatMoney(amountPaid, "NGN")} has been received via Monify.`,
          applicationReference: loan.id,
          amountPaid: formatMoney(amountPaid, "NGN"),
          totalPaid: formatMoney(newAmountPaid, "NGN"),
          remainingBalance: formatMoney(Math.max(0, totalRepayable - newAmountPaid), "NGN"),
          link: url("/account/loans"),
        },
      }).catch((err) => console.error("monify webhook email failed", err));
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Monify webhook error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
