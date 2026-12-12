# NoTypo

A small desktop app that **checks spelling and grammar**, **translates**, and **improves the style** of text in **German, English and French**. Paste text in, review the result, copy it out. No Word plug-ins, no browser extension, no account.

<p align="center"><img src="app/icon-src/icon.svg" width="96" alt="NoTypo icon"></p>

## Features

- **Check**: finds spelling, grammar, punctuation, capitalization and agreement errors. Every fix is shown with a reason; accept one or all, then copy the corrected text.
- **Translate** between German, English and French, with a formal (Sie / vous) or informal (du / tu) toggle.
- **Improve**: rewrites for clarity and tone and lists what changed. It never replaces your text on its own.
- **Language**: automatic detection, or pin German, English or French.
- **Hotkey** `Cmd+Shift+T` (macOS) / `Ctrl+Shift+T` (Windows) brings the app up and fills it from your clipboard. Menu bar / tray icon.
- **Limit**: about 2 A4 pages (7,000 characters) per run.
- Light and dark mode, translucent "glass" window on macOS.

## Privacy

NoTypo has no server and stores nothing: no history, no logs, no analytics. When you press the run button, the text is sent to the **Claude API** (Anthropic) and the result comes back. **Do not use it for secrets or confidential text.** The hotkey only pastes your clipboard into the window; running it automatically is an opt-in setting, because a clipboard can hold a password.

Your API key stays on the Rust side of the app and is never given to the web view; the web view is not allowed to connect to the internet at all.

## Setup

You need your own Anthropic API key (console.anthropic.com, with some credit; checking a page of text costs a fraction of a cent with the default model).

**The app never asks for the key in its window.** Store it once:

- **macOS**: open *Keychain Access* → select the **login** keychain → *File → New Password Item…* and enter
  - Keychain Item Name: `NoTypo`
  - Account Name: `notypo`
  - Password: your API key

  Then restart NoTypo. (macOS may ask once whether NoTypo may read the item: choose *Always Allow*.)
- **Any platform**: set the `ANTHROPIC_API_KEY` environment variable and start the app from that environment. On Windows the environment variable is the supported route for now (`setx ANTHROPIC_API_KEY "..."`, then restart).

Never paste your key into chats, issues or commits.

## Build from source

Requirements: Node.js 22+, Rust (via rustup), and on macOS the Xcode command line tools.

```bash
cd app
npm install
npm run tauri -- dev          # run in development
npm run tauri -- build        # build the app (macOS: --bundles app)
```

The built app is in `app/src-tauri/target/release/bundle/`. Builds are **not code-signed**: on macOS right-click the app and choose *Open* the first time; on Windows choose *More info → Run anyway* in SmartScreen.

## Quality tests

`cargo run --example typos` (inside `app/src-tauri`, with `ANTHROPIC_API_KEY` set) runs a small set of typo and false-positive cases against the real Check code, including nearly-right words such as German "Hunt" for "Hund". It calls the API and costs a few cents. Add a case whenever you find an error the app misses.

## Project layout

- `app/src` — React user interface (a thin client)
- `app/src-tauri/src/claude.rs` — all Claude API calls and prompts
- `app/src-tauri/src/lib.rs` — window, tray, hotkey, key lookup
- `.github/` — weekly security audit and dependency updates

## Known limitations

- Windows build is untested, and the translucent window effect is macOS only.
- Not signed or notarized.
- Results come from an AI model: review every suggestion. It can miss errors or, rarely, over-correct.

## Licence

MIT, see `LICENSE`.
