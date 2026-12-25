# A refused renewal gets five nights

**Date:** 2026-12-25 · **Status:** accepted

## Decision

When the bank refuses the monthly charge, the plan stays and the sweep tries again on the next nights, five attempts in
all. Then the customer is on Free. A paid attempt continues from the old end date, so the extra nights are not free.
Failures that say nothing about the card never count: an outage, another Comgate code, missing keys.

## Why

Comgate answers code 1500 both for an unpaid charge and for its own error, and its FAQ advises to repeat the charge up
to five times with a delay. Before, one such answer ended the plan the same night.

## Based on

- The codes 1317, 1318, 1319 and 1500 come from a web search over Comgate's documentation; the pages themselves could
  not be opened. Not checked against the real shop.
- The behaviour is verified by the end-to-end tests against the local sandbox.

## Rejected

- **Ending the plan at the first refusal:** a failure at Comgate would take the plan from everyone due that night.
- **Trying without a limit:** a dead card would keep the plan for free.

## Breaks if

Comgate uses another code for a refused card: the plan would then stay, with `subscription.renewal_failed` every night.
