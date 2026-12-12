// Bridges the UI to the desktop shell (Tauri). In a plain browser it falls back to web APIs.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
export const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
/** Only whether a key exists is ever exposed to the UI; the key itself stays in Rust. */
export async function hasKey(): Promise<boolean> {
  return isDesktop ? invoke<boolean>("has_api_key") : false;
}

export const clipboardRead = (): Promise<string> =>
  isDesktop ? readText() : navigator.clipboard.readText();
export const clipboardWrite = (t: string): Promise<void> =>
  isDesktop ? writeText(t) : navigator.clipboard.writeText(t);

/** Fires when the global hotkey is pressed (desktop only). Returns an unsubscribe function. */
export async function onHotkey(cb: () => void): Promise<() => void> {
  if (!isDesktop) return () => {};
  return listen("hotkey", cb);
}
