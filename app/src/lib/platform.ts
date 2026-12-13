// Bridges the UI to the desktop shell (Tauri). In a plain browser it falls back to web APIs.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
export type Provider = "claude" | "groq" | "custom";
export type Services = { claude: boolean; groq: boolean; custom: [url: string, model: string] | null; blocked: Provider[] };
/** Which services have a key. A stored key is never returned to the UI; it stays in Rust. */
export async function loadServices(): Promise<Services> {
  return isDesktop ? invoke<Services>("services") : { claude: false, groq: false, custom: null, blocked: [] };
}
export const saveKey = (provider: Provider, key: string, url = "", model = "") =>
  invoke<void>("save_key", { provider, key, url, model });

export const clipboardRead = (): Promise<string> =>
  isDesktop ? readText() : navigator.clipboard.readText();
export const clipboardWrite = (t: string): Promise<void> =>
  isDesktop ? writeText(t) : navigator.clipboard.writeText(t);

/** Fires when the global hotkey is pressed (desktop only). Returns an unsubscribe function. */
export async function onHotkey(cb: () => void): Promise<() => void> {
  if (!isDesktop) return () => {};
  return listen("hotkey", cb);
}
