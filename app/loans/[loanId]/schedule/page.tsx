import { LoanSchedulePage } from "@/components/loan-schedule-page";
export default async function SchedulePage({ params }: { params: Promise<{ loanId: string }> }) {
  const { loanId } = await params;
  return <LoanSchedulePage loanId={loanId} />;
}
