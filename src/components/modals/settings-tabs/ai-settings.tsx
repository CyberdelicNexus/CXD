"use client";

import React from "react";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CreditTopUpModal } from "@/components/cxd/credit-topup-modal";
import { OwnKeySettings } from "./own-key-settings";
import { useAICredits } from "@/hooks/use-ai-credits";
import { creditCostFor } from "@/lib/ai-credit-config";
import { IMAGE_MODELS } from "@/lib/ai/image-models";

export function AISettings() {
  const { credits, remainingCredits, totalCredits } = useAICredits();
  const [showTopUp, setShowTopUp] = React.useState(false);
  const percentage = totalCredits > 0 ? (remainingCredits / totalCredits) * 100 : 0;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-1 text-lg font-semibold text-foreground">AI</h3>
        <p className="text-sm text-muted-foreground">
          Cyberdelic Assistant runs on Claude, by Anthropic.
        </p>
      </div>

      <section className="rounded-xl border border-purple-500/20 bg-purple-500/10 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-purple-400" />
            <h4 className="text-sm font-semibold text-foreground">Credits</h4>
          </div>
          <div className="text-sm text-foreground">
            <strong className="text-lg">{remainingCredits}</strong>
            <span className="text-muted-foreground"> of {totalCredits} left</span>
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-black/20">
          <div className={cn("h-full rounded-full transition-all", percentage > 20 ? "bg-purple-500" : "bg-red-500")}
            style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          A message uses {creditCostFor("chat")} credit. A canvas change uses {creditCostFor("canvasOperations")}.
          An image uses {Math.min(...IMAGE_MODELS.map((m) => m.credits))} to {Math.max(...IMAGE_MODELS.map((m) => m.credits))}, depending on the model.
          {credits?.periodEnd && <> Resets on {credits.periodEnd.toLocaleDateString()}.</>}
        </p>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => setShowTopUp(true)}>Get more credits</Button>
      </section>

      <OwnKeySettings />

      <CreditTopUpModal isOpen={showTopUp} onClose={() => setShowTopUp(false)} />
    </div>
  );
}
