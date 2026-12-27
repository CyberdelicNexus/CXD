// AI Intelligence Layer - Type Definitions

// ============================================================
// Context Aggregator Types
// ============================================================

export interface AIProjectContext {
  version: string;
  projectId: string;
  projectName: string;
  lastUpdated: string;
  framing: FramingContext;
  canvas: CanvasContext;
  map: MapContext;
  plan: PlanContext;
  /** Framework template ids the project was built from; resolved to briefs server-side. */
  frameworkIds?: string[];
}

export interface FramingContext {
  lastUpdated: string;
  intentionCore: {
    projectName: string;
    mainConcept: string;
    coreMessage: string;
  };
  desiredChange: {
    insights: string;
    feelings: string;
    states: string;
    knowledge: string;
  };
  humanContext: {
    audienceNeeds: string;
    audienceDesires: string;
    userRole: string;
  };
  contextAndMeaning: {
    world: string;
    story: string;
    magic: string;
  };
  stateMapping?: Record<string, string>;
  traitMapping?: Record<string, string>;
  sensoryDomains?: Record<string, number>;
  presenceTypes?: Record<string, number>;
  realityPlanes?: { code: string; enabled: boolean; interfaceModality: string }[];
  experienceFlow: {
    description: string;
    stages: {
      id: string;
      name: string;
      narrativeNotes: string;
      estimatedMinutes: number | null;
      engagementDistribution: Record<string, number>;
      presenceTypes: Record<string, number>;
      realityPlanes: Record<string, boolean>;
      sensoryDomains?: Record<string, number>;
    }[];
  };
}

export interface CanvasContext {
  lastUpdated: string;
  elementCount: number;
  elementSummary: { type: string; count: number }[];
  boards: { id: string; title: string; elementCount: number }[];
  connectorCount: number;
  contentDigest: string;
}

export interface MapContext {
  lastUpdated: string;
  faces: FaceContext[];
  diagnostics: { category: string; severity: string; message: string; relatedFaces: string[] }[];
  overallCompletion: number;
}

export interface FaceContext {
  id: string;
  label: string;
  completion: number;
  coherence: number;
  state: string;
  taggedElementCount: number;
  taggedElements: { id: string; title: string; excerpt: string }[];
  data: Record<string, unknown>;
  starredMessages: { content: string; timestamp: number }[];
  /** Layer 3: Face-specific AI persona for contextualized guidance */
  persona?: {
    role: string;
    tone: string;
    focus: string;
    questions: string[];
  } | null;
}

export interface PlanContext {
  lastUpdated: string;
  totalTasks: number;
  tasksByStatus: Record<string, number>;
  tasksByPriority: Record<string, number>;
  upcomingDeadlines: { title: string; dueDate: string }[];
}

// ============================================================
// Chat Types
// ============================================================

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  faceKey?: string;
  isStarred?: boolean;
  modelUsed?: string;
  tokenCount?: number;
  tier?: 'chat' | 'analysis';
}

export interface ChatThread {
  id: string;
  projectId: string;
  userId: string;
  faceKey: string;
  messages: AIChatMessage[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// Credit System Types
// ============================================================

export type CreditAction = 'chat' | 'suggestion' | 'analyze' | 'erd' | 'generateElements' | 'canvasOperations';

export const CREDIT_COSTS: Record<CreditAction, number> = {
  chat: 1,
  suggestion: 2,
  analyze: 8,
  erd: 20,
  generateElements: 10,
  canvasOperations: 8,
};
