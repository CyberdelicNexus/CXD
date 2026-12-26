'use client';

import { useState } from 'react';
import { Bot, Check, CornerUpLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { AGENT_NAME, assignedTo, waitingFor } from '@/lib/connect/handoff';
import type { TaskProjection } from '@/types/plan-types';

/** Shows what a creator's agent said about a task, and lets them approve it or hand it back. */
export function AgentHandoff({ task, onUpdate }: { task: TaskProjection; onUpdate: (updates: Partial<TaskProjection>) => void }) {
  const [reply, setReply] = useState('');
  const m = task.taskMetadata;
  if (!m?.agentNote) return null;

  const waiting = waitingFor(m);
  const withAgent = assignedTo(m.assignee) === 'agent' && task.status !== 'completed';
  const handBack = () =>
    onUpdate({ status: 'not_started', assignee: AGENT_NAME, taskMetadata: { needsApproval: false, humanNote: reply.trim() } });

  return (
    <div className="space-y-3 rounded-lg border border-purple-500/30 bg-purple-500/10 p-3">
      <div className="flex items-center gap-2 text-xs font-medium text-purple-200">
        <Bot className="h-3.5 w-3.5" />
        {waiting === 'approval' ? 'Your agent finished this. Does it feel right?' : waiting === 'answer' ? 'Your agent has a question' : 'Note from your agent'}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm text-foreground">{m.agentNote}</p>
      {withAgent && m.humanNote && <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">You replied: {m.humanNote}</p>}
      {waiting && (
        <>
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            maxLength={2000}
            aria-label={waiting === 'approval' ? 'What should change' : 'Your answer'}
            placeholder={waiting === 'approval' ? 'What should change?' : 'Your answer'}
            className="min-h-[70px] resize-none border-white/10 bg-black/40"
          />
          <div className="flex flex-wrap gap-2">
            {waiting === 'approval' && (
              <Button size="sm" onClick={() => onUpdate({ status: 'completed', taskMetadata: { needsApproval: false } })}>
                <Check /> Approve
              </Button>
            )}
            <Button size="sm" variant="secondary" disabled={!reply.trim()} onClick={handBack}>
              <CornerUpLeft /> {waiting === 'approval' ? 'Ask for changes' : 'Answer and hand back'}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Your agent sees this the next time it checks the plan.</p>
        </>
      )}
    </div>
  );
}
