import { useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_CHARS, MODELS, DEFAULT_MODEL, LANG_NAMES, check, translate, improve, applyOne, segments,
  type Lang, type LangChoice, type Issue, type CheckResult, type TranslateResult, type ImproveResult,
} from "./lib/notypo";
import { isDesktop, isMac, loadServices, clipboardRead, clipboardWrite, onHotkey, type Provider, type Services } from "./lib/platform";
import Setup, { PROVIDERS } from "./Setup";

type Mode = "check" | "translate" | "improve";
const MODEL_STORE = "notypo.model";
const AUTO_STORE = "notypo.autoCheckOnHotkey";
const NOTICE_STORE = "notypo.noticeAccepted";
const PROVIDER_STORE = "notypo.provider";
const MODE_LABEL: Record<Mode, string> = { check: "Check", translate: "Translate", improve: "Improve" };
const RUN_LABEL: Record<Mode, string> = { check: "Check text", translate: "Translate", improve: "Improve text" };

function Segmented<T extends string>(p: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={p.label}>
      {p.options.map((o) => (
        <button key={o.value} className={p.value === o.value ? "on" : ""} onClick={() => p.onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export default function App() {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("check");
  const [lang, setLang] = useState<LangChoice>("auto");
  const [target, setTarget] = useState<Lang>("en");
  const [formal, setFormal] = useState(true);
  const [services, setServices] = useState<Services | null>(null);
  const [provider, setProvider] = useState<Provider>(() => (localStorage.getItem(PROVIDER_STORE) as Provider | null) ?? "claude");
  const [setup, setSetup] = useState<{ start?: Provider } | null>(null);
  const [model, setModel] = useState(() => localStorage.getItem(MODEL_STORE) ?? DEFAULT_MODEL);
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [noticeOk, setNoticeOk] = useState(() => localStorage.getItem(NOTICE_STORE) === "1");
  const [autoCheck, setAutoCheck] = useState(() => localStorage.getItem(AUTO_STORE) === "1");
  const autoCheckRef = useRef(autoCheck); autoCheckRef.current = autoCheck;

  const [checkRes, setCheckRes] = useState<CheckResult | null>(null);
  const [trRes, setTrRes] = useState<TranslateResult | null>(null);
  const [impRes, setImpRes] = useState<ImproveResult | null>(null);

  const ready = (s: Services | null, p: Provider) => !!s?.[p];
  const keyOk = ready(services, provider);
  const over = text.length > MAX_CHARS;
  const empty = text.trim().length === 0;
  const canRun = !busy && !over && !empty && keyOk;
  const hasResult = mode === "check" ? !!checkRes : mode === "translate" ? !!trRes : !!impRes;

  useEffect(() => {
    loadServices().then((s) => {
      setServices(s);
      const usable = (Object.keys(PROVIDERS) as Provider[]).filter((p) => ready(s, p));
      // First run: nothing is set up yet, so show the guide. Otherwise use a service that has a key.
      if (usable.length === 0 && s.blocked.length === 0) { if (isDesktop) setSetup({}); }
      // Never switch away from a blocked service on its own: the text would go somewhere else.
      else setProvider((p) => (usable.includes(p) || s.blocked.includes(p) ? p : usable[0] ?? s.blocked[0]));
    }).catch((e) => setError(String(e)));
  }, []);

  function chooseProvider(next: Provider) {
    if (!ready(services, next)) { setSetup({ start: next }); return; }
    setProvider(next); localStorage.setItem(PROVIDER_STORE, next);
    setCheckRes(null); setTrRes(null); setImpRes(null); setError("");
  }
  async function keySaved(next: Provider) {
    setSetup(null); setError("");
    try {
      setServices(await loadServices());
      setProvider(next); localStorage.setItem(PROVIDER_STORE, next);
    } catch (e) { setError(String(e)); }
  }

  // Global hotkey: window comes to the front, text is filled from the clipboard and checked straight away.
  useEffect(() => {
    let off = () => {};
    onHotkey(async () => {
      try {
        const t = await clipboardRead();
        if (t.trim()) { setText(t); setCheckRes(null); setTrRes(null); setImpRes(null); if (autoCheckRef.current) setAutoRun(true); }
      } catch { /* clipboard empty */ }
    }).then((u) => { off = u; });
    return () => off();
  }, []);

  async function run() {
    if (!canRun) return;
    setBusy(true); setError(""); setCopied(false);
    try {
      if (mode === "check") setCheckRes(await check(provider, model, text, lang));
      else if (mode === "translate") setTrRes(await translate(provider, model, text, target, formal, lang));
      else setImpRes(await improve(provider, model, text, lang));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  const runRef = useRef(run); runRef.current = run;

  useEffect(() => { if (autoRun && keyOk) { setAutoRun(false); runRef.current(); } }, [autoRun, keyOk, text]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); runRef.current(); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);

  function accept(i: number) {
    if (!checkRes) return;
    const next = applyOne(text, checkRes.issues[i]);
    if (next === null) { setError(`"${checkRes.issues[i].original}" is no longer in the text.`); return; }
    setText(next);
    setCheckRes({ ...checkRes, issues: checkRes.issues.filter((_, n) => n !== i) });
  }
  function acceptAll() {
    if (!checkRes) return;
    let t = text; const left: Issue[] = [];
    for (const issue of checkRes.issues) { const n = applyOne(t, issue); if (n === null) left.push(issue); else t = n; }
    setText(t); setCheckRes({ ...checkRes, issues: left });
  }
  async function copy(value: string) {
    await clipboardWrite(value); setCopied(true); setTimeout(() => setCopied(false), 1500);
  }
  async function paste() {
    try { setText(await clipboardRead()); } catch { setError("Clipboard access was blocked."); }
  }
  function clearAll() { setText(""); setCheckRes(null); setTrRes(null); setImpRes(null); setError(""); }
  function saveModel(m: string) { setModel(m); localStorage.setItem(MODEL_STORE, m); }

  const preview = useMemo(() => (checkRes ? segments(text, checkRes.issues) : []), [text, checkRes]);

  return (
    <div className="app">
      {!noticeOk && (
        <div className="overlay">
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="notice-title">
            <h2 id="notice-title">Before you start</h2>
            <p>NoTypo sends the text you check, translate or improve to the <b>AI service you choose</b> (such as Claude or Groq) to process it. Nothing is stored by NoTypo itself.</p>
            <p><b>Don't use it for secrets or confidential text</b> such as passwords, personal data or client documents that must not leave your computer.</p>
            <div className="row"><button className="primary" autoFocus onClick={() => { localStorage.setItem(NOTICE_STORE, "1"); setNoticeOk(true); }}>I understand</button></div>
          </div>
        </div>
      )}
      <header className="bar" data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region><span className="logo">T<i>✓</i></span> NoTypo</div>

        <div className="controls">
          <Segmented label="Language" value={lang} onChange={setLang}
            options={[{ value: "auto", label: "Auto" }, { value: "de", label: "DE" }, { value: "en", label: "EN" }, { value: "fr", label: "FR" }]} />
          <Segmented label="Mode" value={mode} onChange={(m) => { setMode(m); setError(""); setCopied(false); }}
            options={(Object.keys(MODE_LABEL) as Mode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))} />
          {mode === "translate" && (
            <>
              <span className="arrow">→</span>
              <Segmented label="Translate to" value={target} onChange={setTarget}
                options={(Object.keys(LANG_NAMES) as Lang[]).map((l) => ({ value: l, label: l.toUpperCase() }))} />
              <label className={"toggle" + (target === "en" ? " off" : "")} title="Sie / vous instead of du / tu">
                <input type="checkbox" checked={formal} disabled={target === "en"} onChange={(e) => setFormal(e.target.checked)} /> Formal
              </label>
            </>
          )}
        </div>

        <select aria-label="AI service" title="AI service" value={provider} onChange={(e) => chooseProvider(e.target.value as Provider)}>
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => <option key={p} value={p}>{PROVIDERS[p]}{services && !ready(services, p) ? " (set up…)" : ""}</option>)}
        </select>
        <button className="icon" title="Settings" onClick={() => setShowSettings(!showSettings)}>⚙</button>
      </header>

      {noticeOk && setup && <Setup start={setup.start} onDone={keySaved} onClose={() => setSetup(null)} />}
      {showSettings && <Settings hasKey={keyOk} provider={provider} onSetup={() => setSetup({ start: provider })} model={model} onModel={saveModel} autoCheck={autoCheck}
        onAutoCheck={(v) => { setAutoCheck(v); localStorage.setItem(AUTO_STORE, v ? "1" : "0"); }} onClose={() => setShowSettings(false)} />}
      {services && !keyOk && !showSettings && (
        <div className="banner">
          {services.blocked.includes(provider)
            ? `NoTypo could not read your ${PROVIDERS[provider]} key. Quit and reopen NoTypo, and allow access if asked. `
            : "No API key found. "}
          <button className="link" onClick={() => setSetup({})}>Set up</button>
        </div>
      )}

      <main className="panes">
        <section className="pane input">
          <textarea value={text} placeholder="Paste or type your text here…" spellCheck={false} autoFocus
            onChange={(e) => setText(e.target.value)} />
          <div className="foot">
            <button className="ghost" onClick={paste}>Paste</button>
            <button className="ghost" onClick={clearAll} disabled={empty}>Clear</button>
            <span className={"count" + (over ? " over" : "")}>{text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}</span>
            <button className="primary run" disabled={!canRun} onClick={run}>
              {busy ? "Working…" : RUN_LABEL[mode]} <kbd>{isMac ? "⌘" : "Ctrl"}↵</kbd>
            </button>
          </div>
          {over && <div className="error">{(text.length - MAX_CHARS).toLocaleString()} characters too many (about 2 A4 pages max).</div>}
        </section>

        <section className="pane output">
          {error && <div className="error">{error}</div>}

          {!hasResult && !busy && !error && (
            <div className="empty">
              <div className="big">{mode === "check" ? "Spelling and grammar" : mode === "translate" ? "Translation" : "Clearer, smoother writing"}</div>
              <p>Paste your text on the left and press <b>{RUN_LABEL[mode]}</b>.</p>
              {isDesktop && <p className="muted">Shortcut: <kbd>{isMac ? "⌘⇧T" : "Ctrl+Shift+T"}</kbd> from any app pastes your clipboard here.</p>}
            </div>
          )}
          {busy && <div className="empty"><div className="spinner" /><p>Working…</p></div>}

          {mode === "check" && checkRes && !busy && (
            <>
              <div className="summary">
                <b>{LANG_NAMES[checkRes.language]}</b>
                <span className={checkRes.issues.length ? "pill warn" : "pill good"}>
                  {checkRes.issues.length ? `${checkRes.issues.length} issue${checkRes.issues.length > 1 ? "s" : ""}` : "No errors"}
                </span>
              </div>
              <div className="doc">{preview.map((s, k) => s.n === undefined ? <span key={k}>{s.text}</span> : <mark key={k}>{s.text}</mark>)}</div>
              {checkRes.issues.length > 0 && (
                <ul className="issues">
                  {checkRes.issues.map((i, n) => (
                    <li key={n}>
                      <div className="fix"><span className="tag">{i.category}</span><del>{i.original}</del> → <ins>{i.replacement}</ins></div>
                      <div className="reason">{i.reason}</div>
                      <button onClick={() => accept(n)}>Accept</button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="actions">
                {checkRes.issues.length > 0 && <button onClick={acceptAll}>Accept all</button>}
                <button className="primary" onClick={() => copy(text)}>{copied ? "Copied ✓" : "Copy corrected text"}</button>
              </div>
            </>
          )}

          {mode === "translate" && trRes && !busy && (
            <>
              <div className="summary"><b>{LANG_NAMES[trRes.source_language]}</b> → <b>{LANG_NAMES[target]}</b></div>
              <div className="doc">{trRes.translation}</div>
              <div className="actions"><button className="primary" onClick={() => copy(trRes.translation)}>{copied ? "Copied ✓" : "Copy translation"}</button></div>
            </>
          )}

          {mode === "improve" && impRes && !busy && (
            <>
              <div className="summary"><b>{LANG_NAMES[impRes.language]}</b></div>
              <div className="doc">{impRes.improved}</div>
              <ul className="changes">{impRes.changes.map((c, n) => <li key={n}>{c}</li>)}</ul>
              <div className="actions">
                <button onClick={() => { setText(impRes.improved); setImpRes(null); }}>Use as my text</button>
                <button className="primary" onClick={() => copy(impRes.improved)}>{copied ? "Copied ✓" : "Copy improved text"}</button>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

function Settings(p: { hasKey: boolean; provider: Provider; onSetup: () => void; model: string; onModel: (m: string) => void; autoCheck: boolean; onAutoCheck: (v: boolean) => void; onClose: () => void }) {
  return (
    <div className="settings">
      {p.provider === "claude" && (
        <label>Model
          <select value={p.model} onChange={(e) => p.onModel(e.target.value)}>
            {MODELS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
      )}
      {isDesktop && (
        <label className="check">
          <input type="checkbox" checked={p.autoCheck} onChange={(e) => p.onAutoCheck(e.target.checked)} />
          Run automatically when I use the hotkey
          <span className="muted">Off by default: your clipboard may hold a password, and running sends it to the AI service.</span>
        </label>
      )}
      <p className={p.hasKey ? "ok" : "muted"}>
        {p.hasKey ? `✓ ${PROVIDERS[p.provider]} is set up. ` : "No API key yet. "}
        <button className="link" onClick={p.onSetup}>{p.hasKey ? "Replace key" : "Add key"}</button>
      </p>
      <p className="muted">NoTypo stores only your choices and your keys (in the system keychain). Your text goes only to the selected AI service.</p>
      <div className="row"><button className="primary" onClick={p.onClose}>Done</button></div>
    </div>
  );
}
