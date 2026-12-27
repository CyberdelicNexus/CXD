/**
 * What the assistant costs, and who can use their own key.
 *
 * One credit is about one US cent of API cost (measured 2026-10: a canvas
 * change is about $0.075 for 8 credits).
 */

import { CREDIT_COSTS, type CreditAction } from "@/types/ai-types";

export function creditCostFor(action: CreditAction): number {
  return CREDIT_COSTS[action];
}

const OWN_KEY_PLANS = ["pro", "lifetime", "beta_tester"];

/** Whether a plan can run the assistant on the user's own key, without credits. */
export function canBringOwnKeys(planId: string): boolean {
  return OWN_KEY_PLANS.includes(planId);
}
