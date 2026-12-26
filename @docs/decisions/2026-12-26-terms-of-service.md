# Terms of service for the whole product

**Date:** 2026-12-26 · **Status:** accepted (owner asked for it); not reviewed by a lawyer

## Decision

`polyglot.monster/terms/` describes the whole service: every interface and feature, AI answers and their limits, rules
of use, friends and shared content, plans, renewals, plan changes, refunds, liability. The sign-in page and the bot's
first screen say that using the service accepts it. Pages with live AI answers say that AI wrote them.

## Why

The owner asked to describe the service in full and protect it legally. The old page covered only sales.

## Based on

- The product: read from the code. Numbers an admin can change are not in the text.
- The Civil Code, read on zakonyprolidi.cz on 2026-12-26: § 1826a (the order button names the duty to pay), § 1827
  (order confirmation and the terms in text form), § 1830 and § 1832 (withdrawal, money back in 14 days), § 2389q
  (changes of a digital service), § 2898 (a consumer's right to compensation cannot be limited in advance).
- Read later the same day, in the official texts: Civil Code § 1811, § 1820, § 1824a, § 1829, § 1752, § 1814,
  § 2389a–2389n and § 1830a (Act 159/2026); Consumer Protection Act 634/1992 § 11, § 13, § 14, § 19 and § 24;
  Government Order 29/2023 (the withdrawal form); 127/2005 § 89 (cookies); 480/2004 § 7; 235/2004 § 6h and § 10i;
  GDPR Art. 13, 28, 46; EU AI Act Art. 50 with the Commission's guidelines (C/2026/6005); DSA Art. 11–19.
  The Czech page `/cs/terms/` exists because § 11 asks for the main facts and complaint rules in Czech.

## Promises the text makes, which people have to keep

An answer to a complaint within 30 days; a refund within 14 days; a confirmation of a withdrawal by email; 14 days'
notice of an important change of the terms; 30 days' notice before closing the service; a reason for every block;
a written confirmation of a complaint and of how it ended; a confirmation of a report of illegal content; a message
before the first charge at a new price when support moves someone to another plan; a copy of a person's data on request,
within a month; an answer about which safeguard covers a company outside the EU.

## Breaks if

A new feature works in a way the page does not describe, or a new company receives data: update the terms and the
privacy policy in the same change, on both terms pages, English and Czech.

## Built later the same day

- **The withdrawal button** (§ 1830a, in force from 2027-01-01): on the Plans page, for 14 days after a purchase. The plan
  ends at once, the money goes back through Comgate, and a plan the purchase replaced comes back.
- **Letters** after a purchase (§ 1824a, § 1827), after every renewal (Comgate asks for it) and after a withdrawal.
  They need a mailbox: until `SMTP_URL` is set none leaves.
- **A way to refuse product news in Telegram** (480/2004 § 7): under every announcement, in the bot's settings and on the site.

## Still missing against the law

The working list is `@docs/tasks/103-before-payments-go-live.md`.

- **A phone number** on the terms page (§ 1811 and § 1820 ask for one; the owner gives it later; `SELLER.phone` prints it).
- **VAT:** buying services from foreign companies (OpenRouter, Neon) makes a Czech company an *identifikovaná osoba*
  (235/2004 § 6h), registration within 15 days (§ 97). Choosing Comgate does not prevent it. For the accountant, together
  with sales to consumers in other countries (§ 10i, 10,000 EUR a year in the EU).
- **Contracts with those who process data for us** (GDPR Art. 28) and the basis for sending data to the USA: not checked.
  OpenRouter's own pages tie its data processing agreement to the Business or Enterprise tier. The code does not ask it
  to skip AI companies that keep prompts, so the policy must not promise that nobody else uses them.
- **Marking of computer-made audio** (AI Act Art. 50(2)): not checked whether the voices we use carry a machine-readable mark.
- **Transcripts of YouTube videos** are read and cached; YouTube's terms and copyright (121/2000 § 39c) were not cleared.
