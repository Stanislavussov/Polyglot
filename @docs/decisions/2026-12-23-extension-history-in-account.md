# History of the extension in the account

**Decision:** words looked up in the extension can also be kept in the account, with their sentence and the page they
were met on. It is off until the learner switches it on in the extension's window, in each browser separately.

**Why:** the addresses of pages say what a person reads. Kept without asking, they could harm the learner if the account
were opened by someone else. Kept by choice, they let the learner find a word from any device.

**The limits:** only words looked up after switching on are sent. Private windows are never recorded. The part of an
address after "#", and a password in it, are cut off before sending. Deleting a word in the extension deletes it in the
account first. A new account in the same browser starts with it off. At most 1,000 words are kept.

**Rejected:** on by default; sending the words already in the browser; keeping the words but not the addresses, since
finding the page again is the point.

**Not confirmed by the owner:** switching off keeps what is already saved until the learner deletes it.

**Breaks if:** the store listing is not changed together with it: "Web history" is now declared in
`apps/extension/store/README.md`.
