"use client";

import { useState, useRef, useEffect } from "react";
import { Key, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAICredits } from "@/hooks/use-ai-credits";
import { useSubscription } from "@/hooks/use-subscription";
import { CreditTopUpModal } from "@/components/cxd/credit-topup-modal";
import { canBringOwnKeys, creditCostFor } from "@/lib/ai-credit-config";

export function NavCreditMeter({ onOpenAISettings }: { onOpenAISettings: () => void }) {
  const { hasAI, subscription } = useSubscription();
  const {
    remainingCredits,
    totalCredits,
    isLow,
    isDepleted,
    ownKey,
    isLoading,
  } = useAICredits();

  const [isOpen, setIsOpen] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClick);
      return () => document.removeEventListener("mousedown", handleClick);
    }
  }, [isOpen]);

  // Don't render for free users without AI
  if (!hasAI) return null;
  if (isLoading) return null;

  // On the user's own key an empty balance stops nothing, so it isn't a warning.
  const empty = isDepleted && !ownKey;
  const low = isLow && !ownKey;
  const percentage = totalCredits > 0 ? Math.round((remainingCredits / totalCredits) * 100) : 0;

  return (
    <div className="relative" ref={ref}>
      {/* Circular trigger - matches other nav buttons */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "h-10 w-10 flex items-center justify-center rounded-full transition-all active:scale-95 group",
          empty
            ? "bg-red-500/10 border border-red-500/20 hover:bg-red-500/15"
            : low
              ? "bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/15"
              : "bg-white/[0.05] border border-white/10 hover:bg-violet-600/20 hover:border-violet-500/50 hover:shadow-[0_0_15px_rgba(139,92,246,0.3)]",
        )}
        title={ownKey ? "Running on your own Claude key" : `${remainingCredits} / ${totalCredits} credits remaining`}
      >
        <Zap
          className={cn(
            "w-4 h-4 transition-colors",
            empty
              ? "text-red-400"
              : low
                ? "text-amber-400"
                : "text-violet-400 group-hover:text-violet-300",
          )}
        />
      </button>

      {/* Popover */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-zinc-900/95 backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl overflow-hidden z-50 animate-[fadeIn_150ms_ease-out]">
          {/* Credit summary */}
          <div className="px-4 pt-4 pb-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-medium">
                AI Credits
              </span>
              <span className="text-xs text-white/70">
                {remainingCredits}
                <span className="text-white/30"> / {totalCredits}</span>
              </span>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  empty
                    ? "bg-red-500"
                    : low
                      ? "bg-amber-500"
                      : percentage > 50
                        ? "bg-emerald-500"
                        : "bg-violet-500",
                )}
                style={{ width: `${Math.max(percentage, 1)}%` }}
              />
            </div>

            {empty && (
              <p className="text-[10px] text-red-400/80 mt-1.5">
                Credits depleted. Messages won&apos;t send.
              </p>
            )}
          </div>

          {/* Divider */}
          <div className="border-t border-white/[0.06]" />

          <div className="space-y-2 px-4 py-3 text-[11px] leading-relaxed text-white/50">
            {ownKey ? (
              <p className="flex items-start gap-2 text-emerald-300/90">
                <Key className="mt-0.5 h-3 w-3 shrink-0" />
                Running on your own Claude key. No credits are used.
              </p>
            ) : (
              <p>
                A message uses {creditCostFor("chat")} credit. A canvas change uses {creditCostFor("canvasOperations")}.
              </p>
            )}
            {canBringOwnKeys(subscription?.plan_id || "free") && (
              <button
                className="text-violet-300 transition-colors hover:text-violet-200"
                onClick={() => {
                  setIsOpen(false);
                  onOpenAISettings();
                }}
              >
                {ownKey ? "Manage your key" : "Use your own Claude key"}
              </button>
            )}
          </div>

          {/* Divider */}
          <div className="border-t border-white/[0.06]" />

          {/* Get more */}
          <div className="p-2">
            <button
              className="w-full px-3 py-2 rounded-lg text-xs font-medium text-violet-300 hover:bg-violet-500/10 transition-colors text-center"
              onClick={() => {
                setIsOpen(false);
                setShowTopUp(true);
              }}
            >
              Get more credits
            </button>
          </div>
        </div>
      )}

      <CreditTopUpModal
        isOpen={showTopUp}
        onClose={() => setShowTopUp(false)}
      />
    </div>
  );
}
