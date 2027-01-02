"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ExternalLink, ImageIcon, Key, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IMAGE_MODELS } from "@/lib/ai/image-models";
import type { KeyProvider } from "@/lib/ai/key-providers";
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

const modelsOf = (provider: KeyProvider) => IMAGE_MODELS.filter((m) => m.provider === provider).map((m) => m.name).join(" and ");

const FORMS: Record<KeyProvider, { label: string; placeholder: string; getKey: string }> = {
  anthropic: { label: "Claude API key", placeholder: "sk-ant-...", getKey: "https://console.anthropic.com/settings/keys" },
  google: { label: "Google API key", placeholder: "AIza...", getKey: "https://aistudio.google.com/apikey" },
  openai: { label: "OpenAI API key", placeholder: "sk-...", getKey: "https://platform.openai.com/api-keys" },
};

function StatePill({ saved }: { saved: SavedKey }) {
  return (
    <span className={cn(
      "rounded-full border px-2 py-0.5 text-[10px] font-medium",
      saved.is_active ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" : "border-border text-muted-foreground",
    )}>
      {saved.is_active ? "In use" : "Off"}
    </span>
  );
}

/** Add, pause or remove one key. */
function KeyControls({ provider, saved, reload }: { provider: KeyProvider; saved: SavedKey | null; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { label, placeholder, getKey } = FORMS[provider];
  const inputId = `own-${provider}-key`;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await reload();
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
      await call("/api/ai/byok", send("POST", { provider, apiKey: draft }));
      setDraft("");
    });
  };

  return (
    <>
      {saved && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy}
            onClick={() => void run(() => call("/api/ai/byok", send("PATCH", { provider, isActive: !saved.is_active })))}>
            {saved.is_active ? "Turn off and use credits" : "Turn on"}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy}
            onClick={() => void run(() => call(`/api/ai/byok?provider=${provider}`, { method: "DELETE" }))}>
            Remove key
          </Button>
        </div>
      )}

      <form onSubmit={save} className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor={inputId} className="text-xs font-medium text-foreground">
            {saved ? "Replace the key" : label}
          </label>
          <a href={getKey} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300">
            Get a key <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="flex gap-2">
          <Input id={inputId} type="password" autoComplete="off" spellCheck={false} placeholder={placeholder}
            value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} />
          <Button type="submit" disabled={busy || !draft.trim()}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Check and save
          </Button>
        </div>
      </form>

      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </>
  );
}

/** The user's own keys: Claude for the assistant, Google and OpenAI for images. */
export function OwnKeySettings() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<SavedKey[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await call<{ allowed: boolean; keys: SavedKey[] }>("/api/ai/byok");
    setAllowed(data.allowed);
    setKeys(data.keys);
  }, []);

  useEffect(() => { load().catch((e) => setError((e as Error).message)); }, [load]);

  const savedFor = (provider: KeyProvider) => keys.find((k) => k.provider === provider) ?? null;
  const claude = savedFor("anthropic");
  const plans = allowed === false && (
    <p className="text-xs text-muted-foreground">Available on the Pro and Lifetime plans.</p>
  );

  return (
    <>
      <section className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-purple-400" />
          <h4 className="text-sm font-semibold text-foreground">Use your own Claude key</h4>
          {claude && <StatePill saved={claude} />}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The assistant runs on your Anthropic account and uses no CXD credits. Anthropic bills you directly.
          The key is encrypted before it is saved and is never shown again.
        </p>
        {plans}
        {allowed && <KeyControls provider="anthropic" saved={claude} reload={load} />}
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      </section>

      <section className="space-y-3 rounded-xl border border-border p-4">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-purple-400" />
          <h4 className="text-sm font-semibold text-foreground">Use your own image keys</h4>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Images are made on your Google or OpenAI account and use no CXD credits. They bill you directly.
          Keys are encrypted before they are saved and are never shown again.
        </p>
        {plans}
        {allowed && (["google", "openai"] as const).map((provider) => {
          const saved = savedFor(provider);
          return (
            <div key={provider} className="space-y-3 border-t border-border pt-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                For {modelsOf(provider)}
                {saved && <StatePill saved={saved} />}
              </div>
              <KeyControls provider={provider} saved={saved} reload={load} />
            </div>
          );
        })}
      </section>
    </>
  );
}
