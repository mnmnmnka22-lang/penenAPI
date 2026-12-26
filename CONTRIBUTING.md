# Contributing / Участие

- Open an issue before big changes. / Для крупных правок сначала создай issue.
- UI text is written in Russian in the source; the English version lives in `web/i18n.js` (add a pair `['Русский текст', 'English text']` for every new string).
- Never commit API keys, keystores or `.env` files. / Не коммить ключи, keystore и `.env`.
- Run the checks: `node --check web/app.js web/i18n.js desktop/src/main.js` and test on both platforms if you touch native code.
- Theme packs: export a `.penentheme.json` from the app and open a Pull Request into `catalog/themes/`, then run `node server/make-index.js catalog`.
