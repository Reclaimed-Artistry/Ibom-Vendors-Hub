import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { LoanApplicationForm } from "./loan-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = publicMetadata({
  title: "Take a Loan · Ibom Vendors Hub",
  description:
    "Apply for business funding with MONEY STEWARD on Ibom Vendors Hub. Fixed 10% monthly interest with flexible 1 to 12 month repayment plans.",
  url: siteUrl("/loan"),
});

export default async function LoanApplicationPage() {
  const user = await getCurrentUser();
  return (
    <LoanApplicationForm
      isSignedIn={Boolean(user)}
      defaultFullName={user?.fullName ?? ""}
    />
  );
}
