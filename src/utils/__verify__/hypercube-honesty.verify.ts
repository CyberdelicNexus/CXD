/**
 * Verification for the Map view's scores and insights.
 * Run: npx tsx src/utils/__verify__/hypercube-honesty.verify.ts
 */
import { createDefaultProject } from '../../types/cxd-schema';
import type { CanvasElement } from '../../types/canvas-elements';
import { calculateFaceIntensities, generateDiagnostics } from '../diagnostic-engine';
import { getInsightMeter } from '../../lib/insight-meter';

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const tagged = (tag: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${tag}-${i}`, type: 'text', x: 0, y: 0, hypercubeTags: [tag] })) as unknown as CanvasElement[];
const fresh = () => createDefaultProject('t', 'Test', 'u') as any;
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

// Empty looks empty
const blank = calculateFaceIntensities(fresh(), []);
check('an untouched project scores 0 on every face', Object.values(blank).every((f) => f.completion === 0), blank);
check('an untouched project has no undeserved state', Object.values(blank).every((f) => f.state === 'undeveloped'), blank);
const touched = fresh();
touched.presenceTypes = { ...touched.presenceTypes, mental: 80 };
check('moving one presence slider counts as one answer of six', Math.abs(calculateFaceIntensities(touched, []).presence.completion - 1 / 6) < 1e-9);
const heard = fresh();
heard.sensoryDomains = { ...heard.sensoryDomains, haptic: 40 };
check('moving one sense counts as one answer of five', Math.abs(calculateFaceIntensities(heard, []).sensoryDomains.completion - 1 / 5) < 1e-9);

// Tagged work counts
const at = (n: number) => calculateFaceIntensities(fresh(), tagged('State Mapping', n)).stateMapping;
check('tagging raises an unframed face', at(1).completion > 0 && at(1).state === 'emerging', at(1));
check('5 tagged elements alone reach 50%', at(5).completion === 0.5, at(5));
check('tagging alone never passes 50%', at(50).completion === 0.5, at(50));
const framed = fresh();
framed.stateMapping = { ...framed.stateMapping, interiorIndividual: words(60) };
const base = calculateFaceIntensities(framed, []).stateMapping.completion;
check('tagging never lowers a framed face', calculateFaceIntensities(framed, tagged('State Mapping', 3)).stateMapping.completion >= base);

// Insights are stable
const uneven = fresh();
uneven.stateMapping = { ...uneven.stateMapping, interiorIndividual: words(120) };
uneven.realityPlanesV2 = (uneven.realityPlanesV2 || []).map((p: any) => ({ ...p, enabled: true }));
const els = [...tagged('State Mapping', 1), ...tagged('Reality Planes', 1)];
const runs = Array.from({ length: 6 }, () => generateDiagnostics(uneven, els));
check('repeated updates give the same insights', new Set(runs.map((r) => r.map((d) => d.id).join('|'))).size === 1);
check('the sample project does produce insights', runs[0].length > 0);
const ids = runs[0].map((d) => d.id);
check('ids are unique', new Set(ids).size === ids.length, ids);
const other = { ...uneven, stateMapping: fresh().stateMapping };
const shared = generateDiagnostics(other, els).filter((d) => runs[0].some((r) => r.message === d.message));
check('an insight keeps its id when others disappear', shared.length > 0 && shared.every((d) => ids.includes(d.id)), shared.map((d) => d.id));

// Meters come from real data
const meter = (category: any, dataPoints: any) => getInsightMeter({ category, chatContext: { dataPoints } } as any);
check('balance reads the real gap', meter('balance', { dominantCompletion: 0.9, completionGap: 0.7 })?.label === '30% balanced');
check('coherence reads the real pair', meter('coherence', { stateCompletion: 0.8, traitCompletion: 0.2, gap: 0.6 })?.label === '25% aligned');
check('integration reads the real face count', meter('integration', { facesWithElements: 2, totalFaces: 6 })?.label === '2/6 faces');
check('no measure means no meter', meter('opportunity', {}) === null && meter('balance', {}) === null);
console.log('\nmeters on the sample project:');
runs[0].forEach((d) => console.log(`  ${d.category}: ${getInsightMeter(d)?.label ?? '(none)'} | ${JSON.stringify(d.chatContext?.dataPoints)}`));

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
