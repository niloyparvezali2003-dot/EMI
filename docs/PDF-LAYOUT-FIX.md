# PDF layout correction

This revision fixes two layout defects in the PDF reports:

- The footer was positioned at `page.height - 25`, which is the bottom content boundary for the configured 25pt margin. PDFKit could automatically create extra pages while laying out footer text. The footer is now drawn 39pt from the page bottom and uses non-wrapping text, keeping it inside the printable area.
- The eight loan summary metrics in the payment-history report (and the summary metrics in the schedule report) are now plain label/value columns without individual bordered cards. The summary is more compact so more of the installment table remains visible on the first page.

Regression tests now assert that one-installment reports contain exactly one PDF page and 19-installment reports contain exactly two pages for both report types.


## Print-friendly table header

- Removed the solid Forest background from PDF table header rows.
- Header labels now use Forest text on the normal white page.
- Added only a top and bottom horizontal Forest rule; no left/right outline or vertical header borders are drawn.
- Applied to both loan-history and repayment-schedule PDFs through the shared table-header renderer.
