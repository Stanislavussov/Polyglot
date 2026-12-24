# Three roles, and the extension given away on its own

**Decision (owner):** a role is changed in one click in the admin panel, and one person can get the browser extension
free while everything else stays paid.

**How:** the roles stay User (`product`), Tester and Admin. Who gets something extra keeps the User role and has it
opened personally, in `feature_grants`. A new key there, `extension`, brings its own daily number of quick
translations and opens word origins and audio, in the extension only. A promo code can carry it too.

**Why:** a role per gift ("teacher", "partner") would mix who a person is with what they were given, and could not end
by itself. The `etymology` key was no answer: it opens word origins in the bot and on the website as well.

**Free, with a limit (owner, same day):** the gift carries a number a day, `limits.extension` on the grant and on the
promo code, set in the admin panel (150 unless changed). The larger of the plan's number and the gift's counts; they
are not added. A grant without a number gets 150 (`EXTENSION_GRANT_DAILY`), never "no limit". Translations and word
origins draw on the number; audio does not, it is not in that count.

**Still counted:** saving a word from the extension makes a full card, so it uses the plan's normal translations. The
safety ceiling holds for everyone. Quick translations of words on a photo share the day's count, so on the website
the plan's number may be spent by the extension.

**Rejected:** selling `extension` inside a plan: plans keep their own daily numbers.

**Not confirmed by the owner:** 150 as the starting number, audio being part of the free extension, and saving staying inside the plan's number.

**Breaks if:** a route outside `/api/ext/` and the extension's settings asks through `extensionAccess`.
