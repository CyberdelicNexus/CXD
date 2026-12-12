'use client';

/**
 * The Plan tab's Mission Control view (platform D362 step 6): the tasks of the Nexus team project
 * that links this canvas. They live in Mission Control; this view reads them and edits title,
 * status, priority, owner and dates through /api/nexus/mission-control, never copying them into
 * the canvas.
 */

import { useState } from 'react';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  MC_PRIORITIES,
  MC_PRIORITY_LABEL,
  MC_STATUSES,
  MC_STATUS_LABEL,
  type McBoard,
  type McTask,
} from '@/lib/nexus/mission-control';

const ERRORS: Record<string, string> = {
  link: 'Sign in to the Canvas from Cyberdelic Nexus once to edit these tasks.',
  team: 'Only the Nexus team can edit Mission Control tasks.',
  missing: 'That task is no longer in this project.',
  start: 'The due day cannot be before the start.',
  title: 'A title needs 1 to 200 characters.',
  down: 'Mission Control did not answer. Try again.',
};

const STATUS_DOT: Record<McTask['status'], string> = {
  todo: 'bg-white/40',
  doing: 'bg-sky-400',
  blocked: 'bg-red-400',
  done: 'bg-emerald-400',
};

const selectClass = 'h-7 rounded-md border border-white/15 bg-black/40 px-2 text-xs text-white/90 hover:bg-white/10 focus:outline-none focus:ring-1 focus:ring-white/30';

interface Props {
  projectId: string;
  board: McBoard;
  onReload: () => void;
  onTaskChange: (task: McTask) => void;
}

export function MissionControlView({ projectId, board, onReload, onTaskChange }: Props) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = board.tasks.filter((task) => task.status !== 'done').length;

  async function save(task: McTask, fields: Record<string, string | null>) {
    setSaving(task.id);
    setError(null);
    try {
      const response = await fetch(`/api/nexus/mission-control/${projectId}/${task.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      const body = (await response.json().catch(() => null)) as { task?: McTask; error?: string } | null;
      if (response.ok && body?.task) onTaskChange(body.task);
      else setError(ERRORS[body?.error ?? 'down'] ?? 'Mission Control refused that change.');
    } catch {
      setError(ERRORS.down);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="h-full overflow-auto gantt-scrollbar p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/50">Mission Control</p>
            <h2 className="text-lg font-medium text-white/90">{board.project.name}</h2>
            <p className="text-xs text-muted-foreground">
              {open} open of {board.tasks.length}. These tasks live in Cyberdelic Nexus; changes here save there.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={onReload} className="gap-2">
              <RefreshCw className="w-4 h-4" />
              Refresh
            </Button>
            {board.project.url && (
              <Button size="sm" variant="outline" asChild className="gap-2 border-white/15">
                <a href={board.project.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4" />
                  Open in Mission Control
                </a>
              </Button>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        )}

        {board.tasks.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/30 px-4 py-8 text-center text-sm text-muted-foreground">
            No tasks in this project yet. Add them in Mission Control.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/30">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-white/50">
                  <th className="px-3 py-2 font-medium">Task</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Priority</th>
                  <th className="px-3 py-2 font-medium">Owner</th>
                  <th className="px-3 py-2 font-medium">Start</th>
                  <th className="px-3 py-2 font-medium">Due</th>
                </tr>
              </thead>
              <tbody>
                {board.tasks.map((task) => (
                  <Row key={task.id} task={task} team={board.team} busy={saving === task.id} onSave={(fields) => save(task, fields)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({
  task,
  team,
  busy,
  onSave,
}: {
  task: McTask;
  team: McBoard['team'];
  busy: boolean;
  onSave: (fields: Record<string, string | null>) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const owners = task.ownerId && !team.some((one) => one.id === task.ownerId) ? [...team, { id: task.ownerId, name: task.owner ?? 'Someone' }] : team;

  function commitTitle() {
    const next = title.trim();
    if (!next || next === task.title) {
      setTitle(task.title);
      return;
    }
    onSave({ title: next });
  }

  return (
    <tr className={`border-b border-white/5 last:border-0 ${task.status === 'done' ? 'opacity-60' : ''}`}>
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[task.status]}`} aria-hidden />
          <input
            aria-label="Title"
            value={title}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={commitTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                setTitle(task.title);
                event.currentTarget.blur();
              }
            }}
            className="min-w-[220px] flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm text-white/90 hover:border-white/15 focus:border-white/30 focus:outline-none"
          />
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-white/50" />}
        </div>
        {(task.milestone || task.people.length > 0) && (
          <p className="pl-4 text-[11px] text-muted-foreground">
            {[task.milestone, task.people.length ? `with ${task.people.join(', ')}` : null].filter(Boolean).join(' · ')}
          </p>
        )}
      </td>
      <td className="px-3 py-2">
        <select aria-label="Status" className={selectClass} value={task.status} disabled={busy} onChange={(event) => onSave({ status: event.target.value })}>
          {MC_STATUSES.map((one) => (
            <option key={one} value={one}>
              {MC_STATUS_LABEL[one]}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2">
        <select aria-label="Priority" className={selectClass} value={task.priority} disabled={busy} onChange={(event) => onSave({ priority: event.target.value })}>
          {MC_PRIORITIES.map((one) => (
            <option key={one} value={one}>
              {MC_PRIORITY_LABEL[one]}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2">
        <select aria-label="Owner" className={selectClass} value={task.ownerId ?? ''} disabled={busy} onChange={(event) => onSave({ owner: event.target.value || null })}>
          <option value="">No owner</option>
          {owners.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2">
        <input aria-label="Start" type="date" className={selectClass} value={task.startOn ?? ''} disabled={busy} onChange={(event) => onSave({ start: event.target.value || null })} />
      </td>
      <td className="px-3 py-2">
        <input aria-label="Due" type="date" className={selectClass} value={task.dueOn ?? ''} disabled={busy} onChange={(event) => onSave({ due: event.target.value || null })} />
      </td>
    </tr>
  );
}
