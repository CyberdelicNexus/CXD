/**
 * Write the reference experience's spec to a file, for engine starters.
 * Run: npx tsx scripts/export-example-xspec.ts <output.json>
 */
import { writeFileSync } from 'fs';
import { compileXSpec } from '../src/lib/connect/compile-xspec';
import { buildMurmurationProject } from '../src/lib/connect/examples/murmuration';

const out = process.argv[2];
if (!out) throw new Error('Pass an output path');
const spec = compileXSpec(buildMurmurationProject());
writeFileSync(out, JSON.stringify(spec, null, 2));
console.log(`${spec.project.name}: ${spec.flow.stages.length} stages, hash ${spec.hash.slice(0, 12)}`);
