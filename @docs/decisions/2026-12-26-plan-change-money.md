# What a change of plan costs

**Date:** 2026-12-26 · **Status:** accepted (owner)

## Decision

- **Plus to Pro:** the paid days left are taken off the first charge. The page says how much is left to pay.
- **Buying in the free week:** the free days are added to the paid month.
- **An admin changes the plan of somebody who pays:** the card is charged on, with the price of the new plan.

## Why

A small sum to add is pleasant to see and moves people to the dearer plan. Before, the customer paid the full price and
lost the days, and a renewal after an admin's change still charged the old price.

## How

Days are whole, the begun one included, so the sum does not change while the page is read. At least 1 euro is charged.
The days are counted again when the money arrives, and the difference becomes a longer or shorter first period.

## Risk

Charging more without the customer's agreement invites chargebacks. So the terms allow it only at the customer's
request, `/plan` shows the next sum, and the admin panel warns. No message is sent to the customer yet.

## Rejected

- **Days added to the end instead of money off:** the price on the page stays high, which does not motivate.
- **Stopping the charges after an admin's change:** the owner wants them to go on.
