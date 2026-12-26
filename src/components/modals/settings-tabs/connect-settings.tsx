"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_NAME } from "@/lib/connect/handoff";

interface ConnectKey {
  id: string;
  name: string;
  token_prefix: string;
  scope: string;
  project_ids: string[] | null;
  expires_at: string;
  last_used_at: string | null;
}
interface ProjectOption { id: string; name: string }

// The Plan tab keeps its assignee names here (assignee-multi-select.tsx).
function offerAgentAsAssignee() {
  try {
    const saved = JSON.parse(localStorage.getItem("plan-assignee-options") ?? "[]");
    const names: string[] = Array.isArray(saved) ? saved : [];
    if (!names.includes(AGENT_NAME)) localStorage.setItem("plan-assignee-options", JSON.stringify([...names, AGENT_NAME]));
  } catch { /* The name can still be typed. */ }
}

const FAILED = "Something went wrong. Try again in a moment.";
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(response.status < 500 && body?.error ? body.error : FAILED);
  return body as T;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true), () => {})}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-purple-300 hover:bg-white/5"
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <code className="block select-all whitespace-pre-wrap break-all rounded-lg border border-border bg-black/30 px-3 py-2.5 text-xs text-foreground">{value}</code>
    </div>
  );
}

export function ConnectSettings() {
  const [keys, setKeys] = useState<ConnectKey[] | null>(null);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [everyProject, setEveryProject] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [canPlan, setCanPlan] = useState(false);
  const [days, setDays] = useState(90);
  const [created, setCreated] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setKeys((await call<{ tokens: ConnectKey[] }>("/api/connect/tokens")).tokens);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
    call<{ projects: ProjectOption[] }>("/api/projects?listing=true")
      .then((r) => setProjects(r.projects.map(({ id, name: title }) => ({ id, name: title }))))
      .catch(() => setError("Your projects could not be loaded. Close settings and try again."));
  }, [load]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await call<{ token: string }>("/api/connect/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, projectIds: everyProject ? null : chosen, canPlan, expiresInDays: days }),
      });
      setCreated(result.token);
      if (canPlan) offerAgentAsAssignee();
      setName("");
      setChosen([]);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await call(`/api/connect/tokens/${id}`, { method: "DELETE" });
      setKeys((list) => list?.filter((k) => k.id !== id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name ?? "A project";
  const ready = name.trim().length > 0 && (everyProject || chosen.length > 0) && !busy;
  const address = typeof window === "undefined" ? "" : `${window.location.origin}/api/mcp`;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-1 text-lg font-semibold text-foreground">Connect your AI agent</h3>
        <p className="text-sm text-muted-foreground">
          Let an agent such as Claude Code read your designs and build from them in Unity or another engine.
          It can read the projects you choose. It can never change your design.
        </p>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

      {created ? (
        <div className="space-y-4 rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
          <div>
            <h4 className="text-sm font-semibold text-foreground">Your key is ready</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Copy it now. CXD does not keep a copy, so it cannot be shown again. Treat it like a password.
            </p>
          </div>
          <CopyField label="Command for Claude Code" value={`claude mcp add --transport http cxd ${address} --header "Authorization: Bearer ${created}"`} />
          <CopyField label="Address for other agents" value={address} />
          <CopyField label="Key" value={created} />
          <p className="text-xs text-muted-foreground">Then ask your agent: “List my CXD projects.”</p>
          <Button size="sm" variant="secondary" onClick={() => setCreated(null)}>I have copied it</Button>
        </div>
      ) : (
        <form onSubmit={create} className="space-y-4 rounded-xl border border-border bg-white/5 p-4">
          <div className="space-y-1.5">
            <label htmlFor="connect-name" className="text-sm font-medium text-foreground">Name</label>
            <Input id="connect-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Claude Code on my laptop" />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">What can it read?</legend>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name="connect-access" checked={!everyProject} onChange={() => setEveryProject(false)} className="accent-purple-500" />
              Only the projects I choose
            </label>
            {!everyProject && (
              <div className="ml-6 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-border bg-black/20 p-2">
                {projects.length === 0 && <p className="px-1 text-xs text-muted-foreground">No projects to show yet.</p>}
                {projects.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm text-foreground hover:bg-white/5">
                    <input
                      type="checkbox"
                      className="accent-purple-500"
                      checked={chosen.includes(p.id)}
                      onChange={(e) => setChosen((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id)))}
                    />
                    <span className="truncate">{p.name}</span>
                  </label>
                ))}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="radio" name="connect-access" checked={everyProject} onChange={() => setEveryProject(true)} className="accent-purple-500" />
              Every project I can open, including new and shared ones
            </label>
          </fieldset>

          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" checked={canPlan} onChange={(e) => setCanPlan(e.target.checked)} className="mt-1 accent-purple-500" />
            <span>
              Let it use the Plan tab
              <span className="block text-xs text-muted-foreground">
                It can add tasks, mark its own as done and hand tasks to you. Anything your participant sees, hears or feels waits for your approval. It cannot delete tasks.
              </span>
            </span>
          </label>

          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1.5">
              <label htmlFor="connect-days" className="text-sm font-medium text-foreground">Stops working after</label>
              <select
                id="connect-days"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={365}>1 year</option>
              </select>
            </div>
            <Button type="submit" disabled={!ready}>
              {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
              Create key
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-foreground">Your keys</h4>
        {keys === null && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {keys?.length === 0 && <p className="text-sm text-muted-foreground">No keys yet.</p>}
        {keys?.map((k) => (
          <div key={k.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-white/5 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {k.name} <span className="font-mono text-xs text-muted-foreground">{k.token_prefix}…</span>
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {k.project_ids ? k.project_ids.map(nameOf).join(", ") : "Every project"} · {k.scope === "plan" ? "reads and plans" : "reads"} · until {day(k.expires_at)} ·{" "}
                {k.last_used_at ? `last used ${day(k.last_used_at)}` : "never used"}
              </p>
            </div>
            {removing === k.id ? (
              <div className="flex flex-shrink-0 gap-2">
                <Button size="sm" variant="destructive" disabled={busy} onClick={() => remove(k.id)}>Remove</Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRemoving(null)}>Keep</Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setRemoving(k.id)}
                aria-label={`Remove ${k.name}`}
                className="flex-shrink-0 rounded-md p-2 text-muted-foreground hover:bg-white/10 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
