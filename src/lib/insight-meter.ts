import type { EnrichedDiagnostic } from '@/types/diagnostics';

export interface InsightMeter {
  /** 0-1, drives the bar width */
  progress: number;
  label: string;
}

const unit = (n: number) => Math.max(0, Math.min(1, n));
const pct = (n: number) => `${Math.round(unit(n) * 100)}%`;

/**
 * The small meter on an insight card. Every value comes from the insight's own
 * dataPoints; when an insight carries nothing measurable the answer is null and
 * the card shows no meter, rather than a made-up number.
 */
export function getInsightMeter(diagnostic: Pick<EnrichedDiagnostic, 'category' | 'chatContext'>): InsightMeter | null {
  const data = diagnostic.chatContext?.dataPoints || {};
  const num = (key: string): number | null => (typeof data[key] === 'number' ? (data[key] as number) : null);

  switch (diagnostic.category) {
    case 'balance': {
      const gap = num('completionGap') ?? num('gap');
      return gap === null ? null : { progress: unit(1 - gap), label: `${pct(1 - gap)} balanced` };
    }
    case 'coverage': {
      const tagged = num('elementCount');
      if (tagged !== null) return { progress: unit(tagged / 3), label: `${tagged}/3 elements` };
      const meaning = num('meaningCompletion');
      return meaning === null ? null : { progress: unit(meaning), label: `Meaning ${pct(meaning)}` };
    }
    case 'coherence': {
      // Two faces that should develop together: how far the weaker one has got.
      const pair = Object.keys(data).filter((k) => k.endsWith('Completion')).map((k) => num(k) ?? 0);
      if (pair.length !== 2 || Math.max(...pair) === 0) return null;
      const ratio = Math.min(...pair) / Math.max(...pair);
      return { progress: unit(ratio), label: `${pct(ratio)} aligned` };
    }
    case 'risk': {
      const planes = num('activePlaneCount');
      const max = num('recommendedMax');
      if (planes !== null && max !== null) return { progress: unit(planes / 7), label: `${planes} planes, ${max} max` };
      const meaning = num('meaningCompletion');
      if (meaning !== null) return { progress: unit(meaning), label: `Meaning ${pct(meaning)}` };
      const presence = num('presenceCompletion');
      return presence === null ? null : { progress: unit(presence), label: `Presence ${pct(presence)}` };
    }
    case 'integration': {
      const faces = num('facesWithElements') ?? num('coherentFaceCount');
      const total = num('totalFaces');
      return faces === null || !total ? null : { progress: unit(faces / total), label: `${faces}/${total} faces` };
    }
    default:
      return null;
  }
}
