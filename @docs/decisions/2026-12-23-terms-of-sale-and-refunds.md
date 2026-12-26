# Terms of sale: the seller and the refund rule

The page now covers the whole service: [2026-12-26-terms-of-service.md](2026-12-26-terms-of-service.md). The seller and
the refund rule below still hold.

**Decision:** The website publishes terms of sale at `polyglot.monster/terms/`. The seller is BOOKCAMP s.r.o.
A buyer gets the full amount back within 14 days of buying a plan, even if the plan was used.

**Why:** Card checkout needs published terms, and the Chrome Web Store asks for terms of sale and refunds where users pay.

**Based on:** The seller was named by the owner; its details come from the Czech business register (ARES, verified
2026-12-23: active, not a VAT payer). The refund rule is a proposal that the owner accepts by merging it. No lawyer has
reviewed the text.

**Rejected:** Asking the buyer to waive the right of withdrawal: it needs an explicit consent step at checkout.

**Breaks if:** The company changes its address, becomes a VAT payer (the terms say it is not), or another company
starts selling. Change `SELLER` in `apps/landing/src/links.ts` and the price section of the terms.
