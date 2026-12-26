# Chrome Web Store page

What goes into the [developer dashboard](https://chrome.google.com/webstore/devconsole). The name and
the short summary are not here: the store takes them from `static/_locales`, in all 11 languages.

## Package

`pnpm --filter @polyglot/extension package` → upload `dist/polyglot-chrome.zip`. For an update, raise
`version` in `package.json` first.

## Store listing

- **Category:** Education
- **Language:** English
- **Homepage URL:** `https://polyglot.monster/`
- **Store icon:** `static/icons/128.png`
- **Screenshots:** `screenshots/1.png`, `2.png`, `3.png` (1280×800)
- **Small promo tile:** `screenshots/promo.png` (440×280)

**Description:**

```text
Reading in another language? Select a word, right-click it and choose "Translate with Polyglot". A small card shows the translation right on the page.

• Translate a word or a short phrase on almost any page, or type one in the extension's window.
• The translation fits the sentence the word stands in.
• Go deeper when you want: a short definition, what a term or a name is (with Wikipedia), synonyms, examples, usage and where the word comes from (Plus and Pro plans).
• Choose what the card shows, and in what order.
• Find a word again: the extension's window keeps your words with a link to the page. This list stays in your browser unless you choose to keep it in your account too.
• Save it to your Polyglot dictionary in one click and review it later.
• Listen to how the word sounds (Pro plan).
• Use the keyboard: Alt+Shift+P.

The extension looks at a page only when you ask for a translation. It does not collect your browsing history and shows no ads.

You need a Polyglot Monster account. It is free to start; the number of translations a day depends on your plan.

Languages: English, Russian, Czech, German, French, Spanish, Italian, Portuguese, Ukrainian, Polish and Kazakh.
```

**Description, Russian:**

```text
Читаете на другом языке? Выделите слово, нажмите правую кнопку мыши и выберите Polyglot. Небольшая карточка покажет перевод прямо на странице.

• Переводите слово или короткую фразу почти на любой странице или введите их в окне расширения.
• Перевод учитывает предложение, в котором стоит слово.
• Узнайте больше, когда нужно: короткое определение, что это за термин или имя (с Википедией), синонимы, примеры, употребление и происхождение слова (тарифы Plus и Pro).
• Выберите, что показывает карточка и в каком порядке.
• Найдите слово снова: окно расширения помнит ваши слова и ссылку на страницу. Этот список остаётся в вашем браузере, если вы сами не включите его хранение и в аккаунте.
• Сохраняйте слово в словарь Polyglot одним нажатием и повторяйте позже.
• Слушайте, как звучит слово (тариф Pro).
• Пользуйтесь клавишами: Alt+Shift+P.

Расширение смотрит на страницу, только когда вы просите перевод. Оно не собирает историю просмотров и не показывает рекламу.

Нужен аккаунт Polyglot Monster. Начать можно бесплатно; число переводов в день зависит от тарифа.

Языки: английский, русский, чешский, немецкий, французский, испанский, итальянский, португальский, украинский, польский и казахский.
```

## Privacy

- **Privacy policy URL:** `https://polyglot.monster/privacy/`
- **Single purpose:** Translate and explain a word the user selects on a web page and save it to their Polyglot dictionary.
- **Remote code:** No.

| Permission | Justification |
|---|---|
| `activeTab` | Opens the translation card on the current page, only at the moment the user asks for a translation there. |
| `scripting` | Places the translation card on that page after the user's request. |
| `contextMenus` | Adds "Translate with Polyglot" to the right-click menu of selected text. |
| `storage` | Keeps the key of the connected account, the words waiting to be saved and the learner's own history of looked-up words, which leaves the browser only if the learner switches on keeping it in their account (off by default). |
| `alarms` | Sends a saved word again when the connection was lost. |
| Host `learn.polyglot.monster/extension/*` | Our own page where the user connects the extension to their account. |

**Data collected** (tick these, nothing else):

- Personally identifiable information: no. Health: no. Financial: no. Location: no. User activity: no.
- **Web history: yes** — only for users who switch on "Keep in my account too" (off by default): the address and title of the page where a word was looked up, saved in their own account so they can find it again.
- **Authentication information: yes** — the key of the connected account.
- **Website content: yes** — the word the user selected, the sentence around it (up to 300 characters) and the language of the page.

Tick all three certifications: no sale, no unrelated use, no use for creditworthiness.

## Test instructions for the reviewer

```text
1. Click the toolbar icon, then Connect. Sign in with any Google account; it is free, no payment is needed.
2. If asked, choose your own language and one language to learn.
3. If the Connect page does not come back by itself, click the toolbar icon and Connect again, then press Connect on the page.
4. Open https://de.wikipedia.org/wiki/Fenster, select one word, right-click it and choose "Translate with Polyglot".
5. Press Save. The word appears at https://learn.polyglot.monster/dictionary/.
Listening to a word needs the paid Pro plan; on the free plan the speaker button explains this.
```

## After approval

Put the store link into `apps/web/src/lib/extension-store.ts`; the website then shows the menu item and
the install page, and the landing page an "Add to Chrome" button in place of "Coming soon".
