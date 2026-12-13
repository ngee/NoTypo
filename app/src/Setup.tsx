import { useState } from "react";
import { saveKey, type Provider } from "./lib/platform";

export const PROVIDERS: Record<Provider, string> = { groq: "Groq", claude: "Claude", custom: "Other" };

/** First-run guide, also used from Settings to add or replace a key. */
export default function Setup(p: { start?: Provider; onDone: (provider: Provider) => void; onClose: () => void }) {
  const [provider, setProvider] = useState<Provider | undefined>(p.start);
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState("");

  function choose(next: Provider | undefined) { setProvider(next); setKey(""); setError(""); }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!provider) return;
    try { await saveKey(provider, key, url, model); setKey(""); p.onDone(provider); }
    catch (err) { setError(String(err)); }
  }

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        {!provider ? (
          <>
            <h2 id="setup-title">How do you want to use NoTypo?</h2>
            <button className="choice" onClick={() => choose("groq")}><b>Free, with Groq</b><span>Create a free account. Limited requests, and less accurate than Claude.</span></button>
            <button className="choice" onClick={() => choose("claude")}><b>My own Claude key</b><span>Paid by use, to Anthropic.</span></button>
            <button className="choice" onClick={() => choose("custom")}><b>Another AI service</b><span>Any OpenAI-compatible service, paid or on your own computer.</span></button>
            <div className="row"><button className="ghost" onClick={p.onClose}>Not now</button></div>
          </>
        ) : (
          <form onSubmit={save}>
            <h2 id="setup-title">{provider === "groq" ? "Get your free Groq key" : provider === "claude" ? "Add your Claude key" : "Connect your AI service"}</h2>
            {provider === "groq" && (
              <ol>
                <li>In your browser, go to <b className="select">console.groq.com</b> and sign up.</li>
                <li>Open <b>API Keys</b> and create a key.</li>
                <li>Copy it and paste it below.</li>
              </ol>
            )}
            {provider === "groq" && <p>In our tests Groq was less accurate than Claude: it sometimes missed a typo or changed the meaning. Check each suggestion before you accept it.</p>}
            {provider === "claude" && <p>Create a key at <b className="select">console.anthropic.com</b> (your account needs some credit), then paste it below.</p>}
            {provider === "custom" && (
              <>
                <label>Address<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/v1" spellCheck={false} /></label>
                <label>Model name<input value={model} onChange={(e) => setModel(e.target.value)} spellCheck={false} /></label>
              </>
            )}
            <label>{provider === "custom" ? "API key (leave empty for a local server)" : "API key"}
              <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" autoFocus />
            </label>
            <p className="muted">The key is saved in your system's keychain. Text you check is sent to {provider === "custom" ? "the service at this address" : provider === "groq" ? "Groq" : "Anthropic"}; don't use NoTypo for confidential text.</p>
            {error && <div className="error">{error}</div>}
            <div className="row">
              <button type="button" className="ghost" onClick={() => (p.start ? p.onClose() : choose(undefined))}>{p.start ? "Cancel" : "Back"}</button>
              <button type="submit" className="primary">Save</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
