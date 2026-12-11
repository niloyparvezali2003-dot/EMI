import { LoanDetailPage } from "@/components/loan-detail-page";
export default async function LoanPage({ params }: { params: Promise<{ loanId: string }> }) {
  const { loanId } = await params;
  return <LoanDetailPage loanId={loanId} />;
}
