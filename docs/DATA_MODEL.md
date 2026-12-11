# Firestore data model and invariants

## Core invariant

A completed installment is a historical snapshot. New loan terms, future interest-rate changes and balance adjustments may rebuild only unpaid rows. They must never mutate paid principal, paid interest, original EMI, payment date or recorded closing balance.

## Loan document

`loans/{loanId}` stores the original terms and a materialized current summary. Monetary fields use integer BDT paisa. The current summary is updated in the same transaction as the payment / adjustment / settlement event that caused the change.

## Installments

Installment IDs are the four-digit installment number (for example `0001`). Rows store projected principal, projected interest, EMI, opening and closing balances, applied rate and calculation method. When payment is recorded, separate actual principal / interest / amount fields are set and the row is marked as a historical snapshot after completion.

## Payment events

Payments are append-only. The document ID is SHA-256 of a caller-generated idempotency UUID, so retries using the same UUID collide deterministically. Payment transactions read the loan, installment, existing payment document and installment sequence before writing.

## Rate changes

Every rate-change document stores old rate, new rate, change date, first effective installment number and recalculation policy. The schedule update occurs in the same Firestore transaction and touches only unpaid rows.

## Adjustments and reconciliations

A reconciliation is an observation: it stores bank balance, website balance, difference and status but does not alter the loan balance. A `balance_adjustment` is a separate event containing signed delta, effective date and reason; it updates current balance prospectively and rebuilds unpaid schedule rows.

## Settlements

Early settlement stores bank-entered settlement amount, fees, other adjustments, actual date and reference. Its transaction marks the loan closed and cancels unpaid rows; paid history remains intact.

## Security

Browser rules deny all access. Server endpoints call `requireSession()` before reading or mutating private data. Firebase Admin credentials must remain server-only. Session cookie values are random tokens; only their SHA-256 digest is used as a Firestore document key.
