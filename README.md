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

## Install (macOS)

1. Build the installer (see *Build from source*) or get the `.dmg` from a release.
2. Open the `.dmg` and drag **NoTypo** onto **Applications**.
3. The first time, macOS may refuse to open an unsigned app: right-click it, choose **Open**, then confirm.
4. Store your API key once (next section) and restart the app.

Apple Silicon only for now.

## Install (Windows)

1. Build the installer (see *Build from source*) or get `NoTypo_<version>_x64-setup.exe` from a release.
2. Run it. It is not code-signed, so SmartScreen may warn: choose *More info → Run anyway*.
3. Store your API key once (next section) and restart the app.

64-bit Windows 10 or 11. NoTypo uses the WebView2 runtime, which Windows 11 already includes.

## Setup

You need your own Anthropic API key (console.anthropic.com, with some credit; checking a page of text costs a fraction of a cent with the default model).

**The app never asks for the key in its window.** Store it once:

- **macOS**: open *Keychain Access* → select the **login** keychain → *File → New Password Item…* and enter
  - Keychain Item Name: `NoTypo`
  - Account Name: `notypo`
  - Password: your API key

  Then restart NoTypo. (macOS may ask once whether NoTypo may read the item: choose *Always Allow*.)
- **Windows**: open *Credential Manager* → **Windows Credentials** → *Add a generic credential* and enter
  - Internet or network address: `notypo.NoTypo`
  - User name: `notypo`
  - Password: your API key

  Then quit NoTypo from the tray icon and start it again.
- **Any platform**: alternatively, set the `ANTHROPIC_API_KEY` environment variable and start the app from that environment.

Never paste your key into chats, issues or commits.

## Using it

1. Copy or type your text into the left pane.
2. Choose the **language** (Auto, DE, EN or FR) and the **mode** (Check, Translate or Improve).
3. Press the run button, or `Cmd+Enter` / `Ctrl+Enter`.
4. Review the result on the right. In Check mode, accept single fixes or all of them, then **Copy corrected text**.

Closing the window only hides it: NoTypo keeps running in the menu bar / tray so the hotkey works. Click the menu bar icon or the app icon to bring the window back, and choose **Quit NoTypo** from the menu bar icon to exit completely.

## Build from source

Requirements: Node.js 22+, Rust (via rustup), and on macOS the Xcode command line tools.

```bash
cd app
npm install
npm run tauri -- dev          # run in development
npm run tauri -- build        # build the app (macOS: --bundles app; Windows: the installer)
```

On Windows you need Node.js, [Rust](https://rustup.rs) and the Visual Studio Build Tools with the *Desktop development with C++* workload.

The built app is in `app/src-tauri/target/release/bundle/` (use `--bundles dmg` for the macOS installer). Builds are **not code-signed** by default: on macOS right-click the app and choose *Open* the first time; on Windows choose *More info → Run anyway* in SmartScreen.

**Optional signing (macOS):** if you have an Apple Development or Developer ID certificate, build with `APPLE_SIGNING_IDENTITY="<certificate name or hash>"` set in your environment. A stable signature stops macOS from asking for your password to read the Keychain after every rebuild. Do not commit the certificate name.

## Troubleshooting

- **"No API key found"**: the Keychain item must be named exactly `NoTypo` with account `notypo`, in the **login** keychain, and the password field must contain the key. Restart the app after adding it.
- **macOS asks for your password when the app starts**: it is asking whether NoTypo may read the Keychain item. Choose *Always Allow*. It asks again after every rebuild of an unsigned app (see *Optional signing*).
- **Window is gone but the app is running**: click the menu bar icon, or click the app icon again.
- **"Your credit balance is too low"**: add credit at console.anthropic.com.
- **A typo was missed or wrongly flagged**: this is an AI model, so it happens. Add the sentence to `app/src-tauri/examples/typos.rs` and open an issue.

## Quality tests

`cargo run --example typos` (inside `app/src-tauri`, with `ANTHROPIC_API_KEY` set) runs a small set of typo and false-positive cases against the real Check code, including nearly-right words such as German "Hunt" for "Hund". It calls the API and costs a few cents. Add a case whenever you find an error the app misses.

## Project layout

- `app/src` — React user interface (a thin client)
- `app/src-tauri/src/claude.rs` — all Claude API calls and prompts
- `app/src-tauri/src/lib.rs` — window, tray, hotkey, key lookup
- `.github/` — weekly security audit and dependency updates

## Known limitations

- The translucent window effect is macOS only.
- On Windows the `Ctrl+Shift+T` hotkey is global, so while NoTypo runs, browsers no longer get it (*reopen closed tab*).
- Not signed or notarized.
- Results come from an AI model: review every suggestion. It can miss errors or, rarely, over-correct.

## Licence

MIT, see `LICENSE`.

---

Enjoy, and may your texts have no typos!

```
  /\_/\     ✓
 ( o.o )  abc
  > ^ <   NoTypo
```
