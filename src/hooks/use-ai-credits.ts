'use client';

import { useState, useEffect, useCallback } from 'react';

// Module-level cache — shared across all hook instances.
// Prevents N simultaneous DB reads when multiple components mount at once.
const CACHE_TTL = 30_000; // 30 seconds
let _cachedCredits: AICreditsInfo | null = null;
let _cacheTime = 0;
let _inFlight: Promise<AICreditsInfo | null> | null = null;

function _invalidateCache() {
  _cachedCredits = null;
  _cacheTime = 0;
  _inFlight = null;
}

// Registered on import, so it runs before any component's own listener refetches.
if (typeof window !== 'undefined') window.addEventListener('ai-credits-changed', _invalidateCache);

async function _fetchCreditsShared(): Promise<AICreditsInfo | null> {
  const now = Date.now();
  if (_cachedCredits && now - _cacheTime < CACHE_TTL) return _cachedCredits;
  if (_inFlight) return _inFlight;

  const request: Promise<AICreditsInfo | null> = fetch('/api/ai/credits')
    .then((res) => {
      if (!res.ok) throw new Error('Failed to fetch credits');
      return res.json();
    })
    .then((data) => {
      const d: AICreditsData = data?.credits;
      if (!d) return null;
      const total = d.monthlyAllowance + d.addonCredits;
      const info: AICreditsInfo = {
        remaining: total - d.usedThisPeriod,
        total,
        used: d.usedThisPeriod,
        periodEnd: d.periodEnd ? new Date(d.periodEnd) : null,
        ownKey: d.ownKey === true,
      };
      // A request overtaken by a balance change must not cache its older answer.
      if (_inFlight === request) {
        _cachedCredits = info;
        _cacheTime = Date.now();
      }
      return info;
    })
    .catch(() => null)
    .finally(() => { if (_inFlight === request) _inFlight = null; });
  _inFlight = request;

  return request;
}

export interface AICreditsData {
  userId: string;
  monthlyAllowance: number;
  usedThisPeriod: number;
  addonCredits: number;
  periodStart: string;
  periodEnd: string;
  ownKey?: boolean;
}

export interface AICreditsInfo {
  remaining: number;
  total: number;
  used: number;
  periodEnd: Date | null;
  /** The assistant runs on the user's own Claude key, so credits are not used. */
  ownKey: boolean;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  amount: number;
  balanceAfter: number;
  reason: string;
  modelUsed: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  creditsConsumed: number | null;
  transactionType: 'usage' | 'addon_purchase' | 'monthly_reset' | 'manual_adjustment';
  projectId: string | null;
  faceKey: string | null;
  createdAt: string;
}

export function useAICredits() {
  const [credits, setCredits] = useState<AICreditsInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchCredits = useCallback(async () => {
    try {
      const result = await _fetchCreditsShared();
      setCredits(result);
    } catch (error) {
      console.error('Error fetching AI credits:', error);
      setCredits(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const consumeCredits = useCallback(async (
    credits: number,
    model: string,
    inputTokens: number,
    outputTokens: number,
    projectId?: string,
    faceKey?: string
  ) => {
    try {
      const res = await fetch('/api/ai/credits/ledger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credits,
          model,
          inputTokens,
          outputTokens,
          projectId,
          faceKey,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 402) {
          // Insufficient credits
          return {
            success: false,
            error: 'insufficient_credits',
            available: data.available,
            required: data.required,
          };
        }
        throw new Error('Failed to consume credits');
      }

      _invalidateCache();
      await fetchCredits();

      return {
        success: true,
        balance: data.balance,
        consumed: data.consumed,
      };
    } catch (error) {
      console.error('Error consuming credits:', error);
      return {
        success: false,
        error: 'consumption_failed',
      };
    }
  }, [fetchCredits]);

  const fetchLedger = useCallback(async (
    limit: number = 50,
    offset: number = 0,
    type?: 'usage' | 'addon_purchase' | 'monthly_reset' | 'manual_adjustment'
  ) => {
    try {
      const params = new URLSearchParams({
        limit: limit.toString(),
        offset: offset.toString(),
      });

      if (type) {
        params.append('type', type);
      }

      const res = await fetch(`/api/ai/credits/ledger?${params}`);
      if (!res.ok) throw new Error('Failed to fetch ledger');

      const data = await res.json();
      return {
        transactions: data.transactions as CreditTransaction[],
        pagination: data.pagination,
      };
    } catch (error) {
      console.error('Error fetching credit ledger:', error);
      return {
        transactions: [],
        pagination: { total: 0, limit, offset, hasMore: false },
      };
    }
  }, []);

  useEffect(() => {
    fetchCredits();
    window.addEventListener('ai-credits-changed', fetchCredits);
    return () => window.removeEventListener('ai-credits-changed', fetchCredits);
  }, [fetchCredits]);

  const remainingCredits = credits?.remaining ?? 0;
  const totalCredits = credits?.total ?? 0;
  const isLow = remainingCredits < totalCredits * 0.2;
  const isDepleted = remainingCredits === 0;

  return {
    credits,
    isLoading,
    refetch: fetchCredits,
    // Individual properties for easier access
    remainingCredits,
    totalCredits,
    ownKey: credits?.ownKey ?? false,
    isLow,
    isDepleted,
    // New credit system functions
    consumeCredits,
    fetchLedger,
  };
}
