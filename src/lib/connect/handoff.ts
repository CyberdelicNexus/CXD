/** How a task passes between a creator and their agent. Used by the server and by the Plan tab. */
import type { TaskMetadata } from '@/types/canvas-elements';

/** The name the agent has in the Plan tab's assignee list. */
export const AGENT_NAME = 'AI agent';

const names = (assignee: string | undefined) => (assignee ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const isAgent = (name: string) => name.toLowerCase() === AGENT_NAME.toLowerCase();

export function assignedTo(assignee: string | undefined): 'agent' | 'human' | 'nobody' {
  const list = names(assignee);
  return list.some(isAgent) ? 'agent' : list.length ? 'human' : 'nobody';
}

/** The people on a task, without the agent. */
export function peopleOn(assignee: string | undefined): string[] {
  return names(assignee).filter((n) => !isAgent(n));
}

/** What the agent is waiting for a person to do, if anything. */
export function waitingFor(m: TaskMetadata | undefined): 'approval' | 'answer' | null {
  if (!m || m.isArchived || m.status === 'completed' || assignedTo(m.assignee) !== 'human') return null;
  if (m.needsApproval) return 'approval';
  return m.status === 'blocked' && m.agentNote ? 'answer' : null;
}
