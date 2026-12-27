"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, Key, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SavedKey { provider: string; is_active: boolean }

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || "Something went wrong. Try again in a moment.");
  return body as T;
}
const send = (method: string, body: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

/** The user's own Claude key: add, pause, remove. */
export function OwnKeySettings() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<SavedKey | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await call<{ allowed: boolean; keys: SavedKey[] }>("/api/ai/byok");
    setAllowed(data.allowed);
    setSaved(data.keys.find((k) => k.provider === "anthropic") ?? null);
  }, []);

  useEffect(() => { load().catch((e) => setError((e as Error).message)); }, [load]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
      window.dispatchEvent(new CustomEvent("ai-credits-changed"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await call("/api/ai/byok", send("POST", { provider: "anthropic", apiKey: draft }));
      setDraft("");
    });
  };

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex items-center gap-2">
        <Key className="h-4 w-4 text-purple-400" />
        <h4 className="text-sm font-semibold text-foreground">Use your own Claude key</h4>
        {saved && (
          <span className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium",
            saved.is_active ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" : "border-border text-muted-foreground",
          )}>
            {saved.is_active ? "In use" : "Off"}
          </span>
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        The assistant runs on your Anthropic account and uses no CXD credits. Anthropic bills you directly.
        The key is encrypted before it is saved and is never shown again.
      </p>

      {allowed === false && (
        <p className="text-xs text-muted-foreground">Available on the Pro and Lifetime plans.</p>
      )}

      {allowed && saved && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => void run(() => call("/api/ai/byok", send("PATCH", { provider: "anthropic", isActive: !saved.is_active })))}>
            {saved.is_active ? "Turn off and use credits" : "Turn on"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy}
            onClick={() => void run(() => call("/api/ai/byok?provider=anthropic", { method: "DELETE" }))}>
            Remove key
          </Button>
        </div>
      )}

      {allowed && (
        <form onSubmit={save} className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="own-claude-key" className="text-xs font-medium text-foreground">
              {saved ? "Replace the key" : "Claude API key"}
            </label>
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300">
              Get a key <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex gap-2">
            <Input id="own-claude-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-..."
              value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} />
            <Button type="submit" disabled={busy || !draft.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Check and save
            </Button>
          </div>
        </form>
      )}

      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </section>
  );
}
