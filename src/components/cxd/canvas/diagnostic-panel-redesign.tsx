"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Info,
  TrendingUp,
  Link2,
  Scale,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  Sparkles,
  Wrench,
  ListPlus,
  Check
} from "lucide-react";
import { cn, extractCenterColor, hexToRgba } from "@/lib/utils";
import { useCXDStore } from "@/store/cxd-store";
import { EnrichedDiagnostic, DiagnosticCategory, ProjectPhase } from "@/types/diagnostics";
import { getFaceDisplayName } from "@/lib/display-utils";
import { getInsightMeter } from "@/lib/insight-meter";
import { fixLabel, loadDismissedInsights, saveDismissedInsights } from "@/lib/insight-actions";
import { DesignOverviewCard } from "./design-overview-card";
import { QuestionChip } from "./question-chip";
import { AIQuestionGenerator } from "./ai-question-generator";

// Face visual identity mapping
const FACE_IDENTITY: Record<string, {
  label: string;
  hue: number;
  glyph: string;
}> = {
  realityPlanes: {
    label: "Reality Planes",
    hue: 280,
    glyph: "M15,8 L25,8 L25,18 L15,18 Z M18,11 L28,11 L28,21 L18,21 Z"
  },
  sensoryDomains: {
    label: "Sensory Domains",
    hue: 45,
    glyph: "M10,20 Q15,15 20,20 T30,20 M10,24 Q15,19 20,24 T30,24"
  },
  presence: {
    label: "Presence Types",
    hue: 195,
    glyph: "M20,15 Q12,20 20,25 Q28,20 20,15 M20,20 m-2,0 a2,2 0 1,0 4,0 a2,2 0 1,0 -4,0"
  },
  stateMapping: {
    label: "State Mapping",
    hue: 160,
    glyph: "M20,20 m-8,0 a8,8 0 1,0 16,0 a8,8 0 1,0 -16,0"
  },
  traitMapping: {
    label: "Trait Mapping",
    hue: 260,
    glyph: "M20,12 L28,20 L20,28 L12,20 Z M16,20 L20,16 L24,20 L20,24 Z"
  },
  contextAndMeaning: {
    label: "Meaning Architecture",
    hue: 320,
    glyph: "M20,20 Q20,15 23,15 Q26,15 26,18 Q26,22 22,22 Q17,22 17,18"
  }
};

interface DiagnosticPanelProps {
  diagnostics: EnrichedDiagnostic[];
  faceCompletions: Record<string, number>;
  onFaceReference?: (faceId: string) => void;
  onSendQuestionToChat?: (question: string, diagnostic: EnrichedDiagnostic) => void;
  onGenerateQuestions?: () => Promise<string[]>;
  onGeneratedQuestionClick?: (question: string) => void;
  /** Ask the assistant for changes that settle the insight. */
  onFix?: (diagnostic: EnrichedDiagnostic) => void;
  /** Credits a fix uses with the current model. */
  fixCost?: number;
  onAddTask?: (diagnostic: EnrichedDiagnostic) => void;
  /** Insights that already have an open task in Plan. */
  taskedInsightIds?: Set<string>;
  isOpen: boolean;
  onToggle: () => void;
}

const CATEGORY_CONFIG: Record<DiagnosticCategory, {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
  color: string;
}> = {
  balance: {
    icon: Scale,
    label: "Balance",
    color: "hsl(280 40% 60%)"
  },
  coverage: {
    icon: CheckCircle2,
    label: "Coverage",
    color: "hsl(195 45% 60%)"
  },
  coherence: {
    icon: Link2,
    label: "Coherence",
    color: "hsl(160 40% 60%)"
  },
  risk: {
    icon: AlertCircle,
    label: "Risk",
    color: "hsl(45 60% 60%)"
  },
  opportunity: {
    icon: TrendingUp,
    label: "Opportunity",
    color: "hsl(260 40% 60%)"
  },
  integration: {
    icon: Info,
    label: "Integration",
    color: "hsl(320 40% 60%)"
  }
};

const SEVERITY_CONFIG = {
  info: {
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/30"
  },
  caution: {
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/30"
  },
  concern: {
    color: "text-orange-400",
    bg: "bg-orange-500/10",
    border: "border-orange-500/30"
  }
};

const PHASE_CONFIG: Record<ProjectPhase, {
  label: string;
  color: string;
  icon: React.ComponentType<{ className?: string }>;
}> = {
  exploring: {
    label: "Exploring",
    color: "hsl(195 60% 60%)",
    icon: Sparkles
  },
  shaping: {
    label: "Shaping",
    color: "hsl(260 50% 65%)",
    icon: TrendingUp
  },
  refining: {
    label: "Refining",
    color: "hsl(160 50% 60%)",
    icon: CheckCircle2
  }
};

type CardState = 'new' | 'seen' | 'asked' | 'resolved';

interface CardLifecycleState {
  state: CardState;
  askedQuestions: Set<string>;
}

export function DiagnosticPanelRedesign({
  diagnostics,
  faceCompletions,
  onFaceReference,
  onSendQuestionToChat,
  onGenerateQuestions,
  onGeneratedQuestionClick,
  onFix,
  fixCost,
  onAddTask,
  taskedInsightIds,
  isOpen,
  onToggle
}: DiagnosticPanelProps) {
  const project = useCXDStore(state => state.getCurrentProject());
  const canvasBackground = project?.canvasBackground || 'radial-gradient(circle at center, #1a0b2e 0%, #000000 100%)';
  const centerColor = extractCenterColor(canvasBackground);
  const panelBgColor = hexToRgba(centerColor, 0.8);
  const scrollbarThumbColor = 'rgba(255, 255, 255, 0.3)';
  const scrollbarTrackColor = hexToRgba(centerColor, 0.3);

  // State
  const [cardStates, setCardStates] = useState<Map<string, CardLifecycleState>>(new Map());
  const [collapsedCategories, setCollapsedCategories] = useState<Set<DiagnosticCategory>>(new Set());
  const [selectedFaceFilter, setSelectedFaceFilter] = useState<string | null>(null);
  const projectId = project?.id;
  const [dismissedCards, setDismissedCards] = useState<Set<string>>(() => loadDismissedInsights(projectId));
  useEffect(() => setDismissedCards(loadDismissedInsights(projectId)), [projectId]);
  const [showDismissed, setShowDismissed] = useState(false);
  const [openCards, setOpenCards] = useState<Set<string>>(new Set());
  const toggleCard = (id: string) =>
    setOpenCards(prev => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [prevDiagnosticIds, setPrevDiagnosticIds] = useState<Set<string>>(new Set());

  // Track new diagnostics and resolved ones
  useEffect(() => {
    const currentIds = new Set(diagnostics.map(d => d.id));
    const newStates = new Map(cardStates);

    // Mark new diagnostics
    diagnostics.forEach(d => {
      if (!prevDiagnosticIds.has(d.id) && !newStates.has(d.id)) {
        newStates.set(d.id, { state: 'new', askedQuestions: new Set() });
        // Auto-transition to 'seen' after 2 seconds
        setTimeout(() => {
          setCardStates(prev => {
            const updated = new Map(prev);
            const cardState = updated.get(d.id);
            if (cardState && cardState.state === 'new') {
              updated.set(d.id, { ...cardState, state: 'seen' });
            }
            return updated;
          });
        }, 2000);
      }
    });

    setCardStates(newStates);
    setPrevDiagnosticIds(currentIds);
  }, [diagnostics]);

  // Group diagnostics by category
  const groupedDiagnostics = useMemo(() => {
    const groups: Record<DiagnosticCategory, EnrichedDiagnostic[]> = {
      balance: [],
      coverage: [],
      coherence: [],
      risk: [],
      opportunity: [],
      integration: []
    };

    diagnostics.forEach(d => {
      if (!dismissedCards.has(d.id)) {
        groups[d.category].push(d);
      }
    });

    return groups;
  }, [diagnostics, dismissedCards]);

  // Filter by selected face
  const filteredGroups = useMemo(() => {
    if (!selectedFaceFilter) return groupedDiagnostics;

    const filtered: Record<DiagnosticCategory, EnrichedDiagnostic[]> = {
      balance: [],
      coverage: [],
      coherence: [],
      risk: [],
      opportunity: [],
      integration: []
    };

    Object.entries(groupedDiagnostics).forEach(([category, items]) => {
      filtered[category as DiagnosticCategory] = items.filter(d =>
        d.relatedFaces.includes(selectedFaceFilter)
      );
    });

    return filtered;
  }, [groupedDiagnostics, selectedFaceFilter]);

  // Get unique faces from diagnostics
  const availableFaces = useMemo(() => {
    const faces = new Set<string>();
    diagnostics.forEach(d => {
      d.relatedFaces.forEach(f => faces.add(f));
    });
    return Array.from(faces);
  }, [diagnostics]);

  // Detect phase
  const currentPhase: ProjectPhase = useMemo(() => {
    if (diagnostics.length === 0) return 'exploring';
    return diagnostics[0].phase;
  }, [diagnostics]);

  // Handle question chip click
  const handleQuestionClick = useCallback((diagnostic: EnrichedDiagnostic, question: string) => {
    if (!onSendQuestionToChat) return;

    // Send question to chat
    onSendQuestionToChat(question, diagnostic);

    // Update card state
    setCardStates(prev => {
      const updated = new Map(prev);
      const cardState = updated.get(diagnostic.id) || { state: 'seen', askedQuestions: new Set() };
      cardState.askedQuestions.add(question);
      cardState.state = 'asked';
      updated.set(diagnostic.id, cardState);
      return updated;
    });
  }, [onSendQuestionToChat]);

  // Handle dismiss
  const handleDismiss = useCallback((diagnosticId: string) => {
    const next = new Set(dismissedCards).add(diagnosticId);
    setDismissedCards(next);
    saveDismissedInsights(projectId, next);
  }, [dismissedCards, projectId]);

  // Handle restore
  const handleRestore = useCallback((diagnosticId: string) => {
    const next = new Set(dismissedCards);
    next.delete(diagnosticId);
    setDismissedCards(next);
    saveDismissedInsights(projectId, next);
  }, [dismissedCards, projectId]);

  const hasAnyDiagnostics = diagnostics.length > 0;
  const dismissedDiagnostics = diagnostics.filter(d => dismissedCards.has(d.id));

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={onToggle}
        className={cn(
          "fixed left-0 top-24 z-50 p-2 rounded-r-lg backdrop-blur-xl border border-l-0 border-border shadow-lg transition-all duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          isOpen && "left-80"
        )}
        style={{ backgroundColor: panelBgColor }}
        title={isOpen ? "Hide diagnostics" : "Show diagnostics"}
      >
        {isOpen ? (
          <ChevronLeft className="w-4 h-4" />
        ) : (
          <ChevronRight className="w-4 h-4" />
        )}
      </button>

      {/* Panel */}
      <div
        className={cn(
          "fixed left-0 top-20 h-[calc(100vh-5rem)] w-80 backdrop-blur-xl border-r border-border shadow-2xl overflow-hidden flex flex-col z-40 transition-transform duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          !isOpen && "-translate-x-full"
        )}
        style={{ backgroundColor: panelBgColor }}
        data-tour-id="map-insights-panel"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              System Insights
            </h2>
            {hasAnyDiagnostics && (() => {
              const phaseConfig = PHASE_CONFIG[currentPhase];
              const PhaseIcon = phaseConfig.icon;
              return (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                  <div style={{ color: phaseConfig.color }}>
                    <PhaseIcon className="w-3 h-3" />
                  </div>
                  <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: phaseConfig.color }}>
                    {phaseConfig.label}
                  </span>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Content */}
        <div
          className="flex-1 overflow-y-auto px-4 py-3 space-y-4"
          style={{
            scrollbarWidth: 'thin',
            scrollbarColor: `${scrollbarThumbColor} ${scrollbarTrackColor}`,
          } as React.CSSProperties}
        >
          {/* Overview Card */}
          {hasAnyDiagnostics && (
            <DesignOverviewCard
              faceCompletions={faceCompletions}
            />
          )}

          {/* Face Filter Bar */}
          {availableFaces.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSelectedFaceFilter(null)}
                className={cn(
                  "px-2 py-1 text-xs rounded-md transition-all",
                  !selectedFaceFilter
                    ? "bg-white/20 text-white font-medium"
                    : "bg-white/5 text-white/60 hover:bg-white/10"
                )}
              >
                All
              </button>
              {availableFaces.map(faceId => {
                const faceInfo = FACE_IDENTITY[faceId];
                if (!faceInfo) return null;
                const hasHighSeverity = diagnostics.some(d =>
                  d.relatedFaces.includes(faceId) &&
                  (d.severity === 'concern' || d.severity === 'caution')
                );
                return (
                  <button
                    key={faceId}
                    onClick={() => setSelectedFaceFilter(faceId === selectedFaceFilter ? null : faceId)}
                    className={cn(
                      "px-2 py-1 text-xs rounded-md transition-all flex items-center gap-1",
                      selectedFaceFilter === faceId
                        ? "font-medium text-white"
                        : "bg-white/5 text-white/60 hover:bg-white/10"
                    )}
                    style={{
                      backgroundColor: selectedFaceFilter === faceId ? `hsl(${faceInfo.hue} 40% 60%)` : undefined
                    }}
                  >
                    {getFaceDisplayName(faceId).replace('Types', '').replace('Mapping', '').replace('Architecture', '').trim()}
                    {hasHighSeverity && <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />}
                  </button>
                );
              })}
            </div>
          )}

          {!hasAnyDiagnostics && (
            <div className="text-center py-8">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6 text-primary/50" />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {Object.values(faceCompletions).every((completion) => completion === 0)
                  ? "Nothing to read yet. Answer a few Framing questions or tag canvas elements and insights will appear here."
                  : "No gaps or tensions found right now."}
              </p>
            </div>
          )}

          {/* Categories */}
          {Object.entries(filteredGroups).map(([category, items]) => {
            if (items.length === 0) return null;

            const config = CATEGORY_CONFIG[category as DiagnosticCategory];
            const Icon = config.icon;
            const isCollapsed = collapsedCategories.has(category as DiagnosticCategory);

            // Auto-expand high severity categories
            const hasHighSeverity = items.some(d => d.severity === 'concern' || d.severity === 'caution');
            const shouldBeExpanded = hasHighSeverity || items.some(d => d.severity === 'concern');

            return (
              <div key={category} className="space-y-2">
                {/* Category header - collapsible */}
                <button
                  onClick={() => {
                    setCollapsedCategories(prev => {
                      const updated = new Set(prev);
                      if (updated.has(category as DiagnosticCategory)) {
                        updated.delete(category as DiagnosticCategory);
                      } else {
                        updated.add(category as DiagnosticCategory);
                      }
                      return updated;
                    });
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1 rounded hover:bg-white/5 transition-colors"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                  )}
                  <Icon
                    className="w-4 h-4"
                    style={{ color: config.color }}
                  />
                  <span
                    className="text-xs font-medium uppercase tracking-wider"
                    style={{ color: config.color }}
                  >
                    {config.label}
                  </span>
                  <span className="text-xs text-muted-foreground/60">
                    ({items.length})
                  </span>
                </button>

                {/* Diagnostic items - only if not collapsed */}
                {!isCollapsed && (
                  <div className="space-y-2">
                    {items.map(diagnostic => {
                      const severityConfig = SEVERITY_CONFIG[diagnostic.severity];
                      const cardState = cardStates.get(diagnostic.id) || { state: 'seen', askedQuestions: new Set() };
                      const meter = getInsightMeter(diagnostic);
                      const questions = diagnostic.chatContext?.suggestedQuestions || [];
                      const isCardOpen = openCards.has(diagnostic.id);
                      const moreId = `insight-more-${diagnostic.id}`;

                      return (
                        <div
                          key={diagnostic.id}
                          className={cn(
                            "group relative rounded-lg p-3 border transition-all",
                            severityConfig.bg,
                            severityConfig.border,
                            cardState.state === 'new' && "animate-pulse",
                            cardState.state === 'asked' && "border-primary/30"
                          )}
                        >
                          {/* Message */}
                          <p className={cn(
                            "text-sm leading-snug",
                            severityConfig.color
                          )}>
                            {diagnostic.message}
                          </p>

                          {/* Every insight ends in something to do */}
                          <div className="mt-2.5 flex items-center gap-1.5">
                            {onFix && (
                              <button
                                type="button"
                                onClick={() => onFix(diagnostic)}
                                title={`The assistant proposes changes for you to approve${fixCost ? `. Uses ${fixCost} credits` : ""}`}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-violet-400/40 bg-violet-500/20 px-2 py-1 text-[11px] font-medium text-violet-100 transition-colors hover:bg-violet-500/30"
                              >
                                <Wrench className="w-3 h-3" /> {fixLabel(diagnostic)}
                              </button>
                            )}
                            {onAddTask && (taskedInsightIds?.has(diagnostic.id) ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-1 text-[11px] text-emerald-300/90">
                                <Check className="w-3 h-3" /> In Plan
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onAddTask(diagnostic)}
                                title="Add this to Plan as a task"
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-white/12 bg-white/5 px-2 py-1 text-[11px] text-white/80 transition-colors hover:bg-white/10"
                              >
                                <ListPlus className="w-3 h-3" /> Add task
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => handleDismiss(diagnostic.id)}
                              title="Hide this insight. You can bring it back below"
                              className="ml-auto whitespace-nowrap rounded-md px-1.5 py-1 text-[11px] text-white/50 transition-colors hover:bg-white/10 hover:text-white/80"
                            >
                              Dismiss
                            </button>
                          </div>

                          {(questions.length > 0 || diagnostic.relatedFaces.length > 0) && (
                            <button
                              type="button"
                              onClick={() => toggleCard(diagnostic.id)}
                              aria-expanded={isCardOpen}
                              aria-controls={moreId}
                              className="-mb-1 mt-1.5 inline-flex items-center gap-1 rounded py-1 text-[11px] text-white/55 transition-colors hover:text-white/85"
                            >
                              <ChevronDown className={cn("w-3 h-3 transition-transform", !isCardOpen && "-rotate-90")} />
                              Questions and faces
                            </button>
                          )}
                          {isCardOpen && (
                            <div id={moreId} className="mt-2 border-t border-white/10 pt-2.5">
                              {/* Progress micro-indicator */}
                              {meter && (
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex-1 h-0.5 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                      className="h-full rounded-full transition-all duration-400 bg-gradient-to-r from-current to-transparent"
                                      style={{
                                        width: `${meter.progress * 100}%`,
                                        color: config.color
                                      }}
                                    />
                                  </div>
                                  <span className="ml-2 text-[10px] text-muted-foreground">
                                    {meter.label}
                                  </span>
                                </div>
                              )}

                              {/* Question chips */}
                              {questions.length > 0 && (
                                <div className="space-y-1.5 mb-3">
                                  {questions.map((question, idx) => (
                                    <QuestionChip
                                      key={idx}
                                      question={question}
                                      onClick={() => handleQuestionClick(diagnostic, question)}
                                      isAsked={cardState.askedQuestions.has(question)}
                                    />
                                  ))}
                                </div>
                              )}

                              {/* Related faces */}
                              <div className="flex items-center justify-between">
                                {diagnostic.relatedFaces.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {diagnostic.relatedFaces.map(faceId => {
                                      const faceInfo = FACE_IDENTITY[faceId];
                                      if (!faceInfo) return null;

                                      const faceColor = `hsl(${faceInfo.hue} 40% 60%)`;

                                      return (
                                        <button
                                          key={faceId}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (onFaceReference) {
                                              onFaceReference(faceId);
                                            } else {
                                              setSelectedFaceFilter(faceId);
                                            }
                                          }}
                                          className={cn(
                                            "flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px]",
                                            "bg-white/5 hover:bg-white/10 border transition-all"
                                          )}
                                          style={{
                                            borderColor: `${faceColor}30`,
                                            color: faceColor
                                          }}
                                          title={`Filter by ${faceInfo.label}`}
                                        >
                                          {faceInfo.label.replace('Types', '').replace('Mapping', '').replace('Architecture', '').trim()}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Asked state indicator */}
                          {cardState.state === 'asked' && (
                            <div className="mt-2 text-xs text-primary italic">
                              Exploring in chat...
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* AI Question Generator */}
          {onGenerateQuestions && onGeneratedQuestionClick && (
            <AIQuestionGenerator
              onGenerateQuestions={onGenerateQuestions}
              onQuestionClick={onGeneratedQuestionClick}
            />
          )}

          {/* Dismissed section */}
          {dismissedDiagnostics.length > 0 && (
            <div className="pt-4 border-t border-white/10">
              <button
                onClick={() => setShowDismissed(!showDismissed)}
                className="w-full flex items-center justify-between px-2 py-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <span>Dismissed ({dismissedDiagnostics.length})</span>
                <span className="text-primary cursor-pointer">{showDismissed ? 'hide' : 'show'}</span>
              </button>
              {showDismissed && (
                <div className="mt-2 space-y-2 opacity-60">
                  {dismissedDiagnostics.map(diagnostic => (
                    <div
                      key={diagnostic.id}
                      className="p-2 rounded bg-white/5 border border-white/5 text-xs flex items-start justify-between gap-2"
                    >
                      <p className="flex-1 text-white/60">{diagnostic.message}</p>
                      <button
                        onClick={() => handleRestore(diagnostic.id)}
                        className="text-primary hover:underline flex-shrink-0"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
