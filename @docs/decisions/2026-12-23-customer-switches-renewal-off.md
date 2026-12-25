# The customer switches the monthly renewal off

**Decision:** The plan page has one button that turns the renewal off and back on. Off means no more charges: the plan works until the paid month ends, then the user is on Free. Stored as `subscriptions.renewal_canceled_at`; the renewal sweep checks it before it asks the provider.

**Why:** Monthly charges cannot start while a customer has no way to stop them. The user chose this on 2026-12-23.

**Based on:** Verified by an integration test on real Postgres (purchase, renewal, switch off, period end, Free, no charge). A renewal charge through our adapter was verified against the Comgate test shop in CZK.

**Rejected:**
- `status = 'canceled'`: that status ends access at once, and the customer paid for the month.
- A confirmation dialog: the switch is reversible until the period ends. Reversed on 2026-12-25, see `2026-12-25-renewal-off-asks-why.md`.

**Breaks if:** the renewal sweep has already read the subscription at the moment of the click; that one charge still goes through.
