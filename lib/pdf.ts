import PDFDocument from "pdfkit";
import { formatMoneyNumber } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import type { InstallmentRecord, LoanRecord, PaymentRecord } from "@/lib/types";
import { splitIntoPdfPages } from "@/lib/domain";

type PdfLoan = LoanRecord & Record<string, unknown>;
type PdfInstallment = InstallmentRecord & Record<string, unknown>;
type PdfPayment = PaymentRecord & Record<string, unknown>;

const FOREST = "#183F35";
const FOREST_LIGHT = "#EAF1EC";
const GOLD = "#D6AC45";
const IVORY = "#F7F5EF";
const GRAPHITE = "#2B2B2B";
const MUTED = "#77736B";
const LINE = "#E7E2D8";
const PAGE_LEFT = 34;
const PAGE_RIGHT = 34;
const ROW_HEIGHT = 18;
const ROWS_PER_PAGE = 18;

function asText(value: unknown, fallback = "—") {
  return value === undefined || value === null || value === "" ? fallback : String(value);
}

function asMinor(value: unknown): number {
  if (value === undefined || value === null || value === "") return 0;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("The report contains an invalid monetary value.");
  return amount;
}

function money(value: unknown) {
  return `BDT ${formatMoneyNumber(asMinor(value))}`;
}

function dateLabel(value: unknown) {
  if (typeof value === "string") return formatDate(value);
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const date = value.toDate() as Date;
    return formatDate(date.toISOString().slice(0, 10));
  }
  return asText(value);
}

function collectPdfBuffer(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    // Do not call doc.end() here. Report content must be drawn first; ending
    // the PDF stream before drawPageHeader/drawTableRow causes PDFKit to push
    // data after EOF ("stream.push() after EOF"). The caller finalizes once
    // all pages have been written.
  });
}

function contentWidth(doc: InstanceType<typeof PDFDocument>) {
  return doc.page.width - PAGE_LEFT - PAGE_RIGHT;
}

function drawPageHeader(doc: InstanceType<typeof PDFDocument>, title: string, loan: PdfLoan, page: number, totalPages: number) {
  const width = contentWidth(doc);
  doc.font("Helvetica-Bold").fontSize(7).fillColor(FOREST).text("PRIVATE EMI MANAGER", PAGE_LEFT, 25, { width });
  doc.font("Helvetica-Bold").fontSize(15).fillColor(GRAPHITE).text(title, PAGE_LEFT, 41, { width: width - 150 });
  doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(`${asText(loan.name)}  ·  ${asText(loan.bankName)}`, PAGE_LEFT, 64, { width: width - 150 });
  doc.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(`Generated ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Dhaka" }).format(new Date())}`, PAGE_LEFT, 82, { width: width - 160 });
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(FOREST).text(`PAGE ${page} OF ${totalPages}`, PAGE_LEFT + width - 115, 82, { width: 115, align: "right" });
  doc.moveTo(PAGE_LEFT, 98).lineTo(PAGE_LEFT + width, 98).lineWidth(1).strokeColor(GOLD).stroke();
}

function drawPageFooter(doc: InstanceType<typeof PDFDocument>, page: number, totalPages: number) {
  // Keep footer content comfortably inside the printable area. Placing text at
  // page.height - 25 crosses PDFKit's bottom content boundary (page.height -
  // bottom margin), which silently creates extra pages during text layout.
  const y = doc.page.height - 39;
  doc.save();
  doc.moveTo(PAGE_LEFT, y - 8).lineTo(doc.page.width - PAGE_RIGHT, y - 8).lineWidth(0.45).strokeColor(LINE).stroke();
  doc.font("Helvetica").fontSize(6.8).fillColor(MUTED).text("Personal record only · Compare all figures with the lender's official statement.", PAGE_LEFT, y, { width: contentWidth(doc) - 100, lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(6.8).fillColor(FOREST).text(`${page} / ${totalPages}`, doc.page.width - PAGE_RIGHT - 70, y, { width: 70, align: "right", lineBreak: false });
  doc.restore();
}

function drawMetric(doc: InstanceType<typeof PDFDocument>, label: string, value: string, x: number, y: number, width: number) {
  // Plain report typography: no individual cards or decorative boxes.
  doc.font("Helvetica-Bold").fontSize(6.4).fillColor(MUTED)
    .text(label.toUpperCase(), x, y, { width, lineBreak: false, ellipsis: true });
  doc.font("Helvetica-Bold").fontSize(8).fillColor(GRAPHITE)
    .text(value, x, y + 10, { width, lineBreak: false, ellipsis: true });
}

function drawLoanSummary(doc: InstanceType<typeof PDFDocument>, loan: PdfLoan, y: number) {
  const width = contentWidth(doc);
  const gap = 8;
  const cellWidth = (width - gap * 2) / 3;
  const metrics: [string, string][] = [
    ["Original principal", money(loan.principalMinor)],
    ["Original annual rate", `${asText(loan.originalRate)}%`],
    ["Current annual rate", `${asText(loan.currentRate)}%`],
    ["Current scheduled EMI", money(loan.currentEmiMinor)],
    ["Total paid", money(loan.totalPaidMinor)],
    ["Outstanding principal", money(loan.currentOutstandingMinor)],
  ];
  metrics.forEach(([label, value], index) => {
    const row = Math.floor(index / 3);
    const col = index % 3;
    drawMetric(doc, label, value, PAGE_LEFT + col * (cellWidth + gap), y + row * 25, cellWidth);
  });
  const termsY = y + 54;
  doc.font("Helvetica").fontSize(7).fillColor(MUTED).text(
    `Disbursed ${dateLabel(loan.disbursementDate)}   ·   First EMI ${dateLabel(loan.firstDueDate)}   ·   Original tenure ${asText(loan.tenureMonths)} months   ·   Status ${asText(loan.status).toUpperCase()}`,
    PAGE_LEFT, termsY, { width },
  );
  return termsY + 14;
}

function drawTableHeader(
  doc: InstanceType<typeof PDFDocument>,
  y: number,
  labels: string[],
  widths: number[],
  numericColumns: Set<number>,
) {
  let x = PAGE_LEFT;
  const height = 23;
  const totalWidth = widths.reduce((sum, value) => sum + value, 0);
  doc.save();
  // Print-friendly table heading: keep the paper white and use only top and
  // bottom horizontal rules. Deliberately do not draw left/right edges or
  // vertical separators around the header row.
  doc.lineWidth(0.75).strokeColor(FOREST);
  doc.moveTo(PAGE_LEFT, y).lineTo(PAGE_LEFT + totalWidth, y).stroke();
  for (let index = 0; index < labels.length; index += 1) {
    const cellWidth = widths[index];
    doc.font("Helvetica-Bold").fontSize(6.6).fillColor(FOREST).text(labels[index], x + 5, y + 8, {
      width: cellWidth - 10,
      align: numericColumns.has(index) ? "right" : "left",
      lineBreak: false,
      ellipsis: true,
    });
    x += cellWidth;
  }
  doc.moveTo(PAGE_LEFT, y + height).lineTo(PAGE_LEFT + totalWidth, y + height).stroke();
  doc.restore();
  return y + height;
}

function drawTableRow(
  doc: InstanceType<typeof PDFDocument>,
  values: string[],
  widths: number[],
  y: number,
  numericColumns: Set<number>,
  rowIndex: number,
) {
  const totalWidth = widths.reduce((sum, value) => sum + value, 0);
  if (rowIndex % 2 === 1) doc.rect(PAGE_LEFT, y, totalWidth, ROW_HEIGHT).fill(IVORY);
  let x = PAGE_LEFT;
  values.forEach((value, index) => {
    doc.font("Helvetica").fontSize(6.8)
      .fillColor(index === values.length - 1 ? FOREST : GRAPHITE)
      .text(value, x + 5, y + 5, {
        width: widths[index] - 10,
        align: numericColumns.has(index) ? "right" : "left",
        lineBreak: false,
        ellipsis: true,
      });
    x += widths[index];
  });
  doc.moveTo(PAGE_LEFT, y + ROW_HEIGHT).lineTo(PAGE_LEFT + totalWidth, y + ROW_HEIGHT).lineWidth(0.3).strokeColor(LINE).stroke();
}

function statusLabel(status: unknown) {
  const key = String(status ?? "pending").toLowerCase();
  if (key === "paid") return "Paid";
  if (key === "partial") return "Part paid";
  if (key === "overdue") return "Overdue";
  if (key === "cancelled") return "Cancelled";
  return "Pending";
}

export async function createSchedulePdf(loan: PdfLoan, installments: PdfInstallment[]) {
  const pages = splitIntoPdfPages(installments, ROWS_PER_PAGE);
  const totalPages = Math.max(1, pages.length);
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margins: { top: 25, bottom: 25, left: PAGE_LEFT, right: PAGE_RIGHT },
    compress: true,
    info: { Title: `Loan repayment schedule - ${loan.name}`, Author: "Private EMI Manager" },
  });
  const output = collectPdfBuffer(doc);
  const width = [55, 82, 122, 122, 135, 135, 122];
  const headings = ["Installment", "Due date", "Principal", "Interest", "Scheduled EMI", "Closing balance", "Status"];
  const numeric = new Set([2, 3, 4, 5]);

  for (let page = 0; page < totalPages; page += 1) {
    if (page > 0) doc.addPage();
    drawPageHeader(doc, "Complete repayment schedule", loan, page + 1, totalPages);
    let y = page === 0 ? drawLoanSummary(doc, loan, 108) : 113;
    y = drawTableHeader(doc, y, headings, width, numeric);
    const rows = pages[page] ?? [];
    rows.forEach((row, index) => drawTableRow(doc, [
      String(row.installmentNumber).padStart(2, "0"),
      dateLabel(row.dueDate),
      money(row.principalMinor),
      money(row.interestMinor),
      money(row.emiMinor),
      money(row.closingBalanceMinor),
      statusLabel(row.status),
    ], width, y + index * ROW_HEIGHT, numeric, index));
    if (rows.length === 0) {
      doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("No installment records are available for this loan.", PAGE_LEFT, y + 13, { width: contentWidth(doc), align: "center" });
    }
    drawPageFooter(doc, page + 1, totalPages);
  }
  doc.end();
  return output;
}

export async function createLoanHistoryPdf(loan: PdfLoan, installments: PdfInstallment[], payments: PdfPayment[]) {
  const pages = splitIntoPdfPages(installments, ROWS_PER_PAGE);
  const totalPages = Math.max(1, pages.length);
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margins: { top: 25, bottom: 25, left: PAGE_LEFT, right: PAGE_RIGHT },
    compress: true,
    info: { Title: `Loan statement and payment history - ${loan.name}`, Author: "Private EMI Manager" },
  });
  const output = collectPdfBuffer(doc);
  const width = [43, 82, 108, 108, 92, 115, 115, 110];
  const headings = ["No.", "Due date", "Scheduled EMI", "Actual paid", "Paid date", "Principal paid", "Interest paid", "Status"];
  const numeric = new Set([2, 3, 5, 6]);
  const paymentByInstallment = new Map<string, PdfPayment[]>();
  for (const payment of payments) {
    const key = String(payment.installmentId ?? "");
    const current = paymentByInstallment.get(key) ?? [];
    current.push(payment);
    paymentByInstallment.set(key, current);
  }

  for (let page = 0; page < totalPages; page += 1) {
    if (page > 0) doc.addPage();
    drawPageHeader(doc, "Loan statement and payment history", loan, page + 1, totalPages);
    let y = page === 0 ? 108 : 113;
    if (page === 0) {
      const gap = 8;
      const cellWidth = (contentWidth(doc) - gap * 3) / 4;
      const metrics: [string, string][] = [
        ["Original principal", money(loan.principalMinor)],
        ["Current annual rate", `${asText(loan.currentRate)}%`],
        ["Original tenure", `${asText(loan.tenureMonths)} months`],
        ["Current EMI", money(loan.currentEmiMinor)],
        ["Total paid", money(loan.totalPaidMinor)],
        ["Principal repaid", money(loan.principalPaidMinor)],
        ["Interest paid", money(loan.interestPaidMinor)],
        ["Outstanding principal", money(loan.currentOutstandingMinor)],
      ];
      metrics.forEach(([label, value], index) => {
        const row = Math.floor(index / 4);
        const col = index % 4;
        drawMetric(doc, label, value, PAGE_LEFT + col * (cellWidth + gap), y + row * 25, cellWidth);
      });
      y += 54;
    }
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(GRAPHITE).text("Installment-wise payment record", PAGE_LEFT, y, { width: contentWidth(doc) });
    y += 15;
    y = drawTableHeader(doc, y, headings, width, numeric);
    const rows = pages[page] ?? [];
    rows.forEach((installment, index) => {
      const linkedPayments = paymentByInstallment.get(String(installment.id)) ?? [];
      const paidMinor = linkedPayments.reduce((sum, payment) => sum + asMinor(payment.paidAmountMinor), 0);
      const principalMinor = linkedPayments.reduce((sum, payment) => sum + asMinor(payment.principalPaidMinor), 0);
      const interestMinor = linkedPayments.reduce((sum, payment) => sum + asMinor(payment.interestPaidMinor), 0);
      const paidDate = linkedPayments.map((payment) => String(payment.paidDate ?? "")).filter(Boolean).sort().at(-1) ?? "—";
      drawTableRow(doc, [
        String(installment.installmentNumber).padStart(2, "0"),
        dateLabel(installment.dueDate),
        money(installment.emiMinor),
        money(paidMinor),
        paidDate === "—" ? paidDate : dateLabel(paidDate),
        money(principalMinor),
        money(interestMinor),
        statusLabel(installment.status),
      ], width, y + index * ROW_HEIGHT, numeric, index);
    });
    if (rows.length === 0) {
      doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("No installment or payment records are available for this loan.", PAGE_LEFT, y + 13, { width: contentWidth(doc), align: "center" });
    }
    drawPageFooter(doc, page + 1, totalPages);
  }
  doc.end();
  return output;
}
