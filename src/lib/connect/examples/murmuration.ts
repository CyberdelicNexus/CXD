/**
 * "Murmuration": the reference experience for CXD Connect.
 *
 * One project that uses every part of the framing and most of the canvas, so
 * the spec compiler and every engine build are judged against the same design.
 * Framing answers are written in the shape the wizard saves; canvas content is
 * authored in the assistant's element format and goes through the same
 * validator, so this file doubles as a sample of what an agent would send.
 */
import { createDefaultProject } from '@/types/cxd-schema';
import type { CXDProject, ExperienceFlowStageV2, RealityPlaneCode } from '@/types/cxd-schema';
import type { BoardElement, CanvasBoard, CanvasEdge, CanvasElement, FreeformElement } from '@/types/canvas-elements';
import { framingToCanvas } from '@/lib/framing-to-canvas';
import { generatedToCanvas, type GeneratedEdge, type GeneratedElement } from '@/lib/ai/element-generation';

// ─── Framing (wizard answers) ────────────────────────────────────────

const planes = (...on: RealityPlaneCode[]): Record<RealityPlaneCode, boolean> => ({
  PR: on.includes('PR'), VR: on.includes('VR'), AR: on.includes('AR'), MR: on.includes('MR'),
  GR: on.includes('GR'), BR: on.includes('BR'), CR: on.includes('CR'),
});

const STAGES: ExperienceFlowStageV2[] = [
  {
    id: 'preparation', name: 'Preparation', estimatedMinutes: 1,
    narrativeNotes: 'You stand on a dark plain at dusk. One warm light floats at chest height. A guide has just opened a vial of wet earth and pine beside you. A voice asks you to rest one controller on your belly and cup the light with your other hand.',
    designIntent: 'Safety and curiosity. The space is almost empty so the light matters. Nothing moves until the participant does.',
    engagementDistribution: { observer: 60, engager: 40, coCreator: 0, architect: 0 },
    presenceTypes: { mental: 50, emotional: 40, social: 20, embodied: 60, environmental: 50, active: 20 },
    realityPlanes: planes('PR', 'VR', 'CR'),
  },
  {
    id: 'induction', name: 'Induction', estimatedMinutes: 1.5,
    narrativeNotes: 'The light swells as you breathe in and dims as you breathe out. Each full breath draws another handful of lights from the dark. They settle into a loose ring around you and begin to breathe with you.',
    designIntent: 'Entrain the breath without instructing it. The participant discovers that the lights are listening.',
    engagementDistribution: { observer: 20, engager: 80, coCreator: 0, architect: 0 },
    presenceTypes: { mental: 60, emotional: 50, social: 10, embodied: 90, environmental: 50, active: 50 },
    realityPlanes: planes('VR', 'GR', 'BR'),
  },
  {
    id: 'journey', name: 'Journey', estimatedMinutes: 2.5,
    narrativeNotes: 'The ring becomes a flock of thousands, folding and turning across the whole sky. Reach out and it leans toward your hand. Move fast and it scatters. Move slowly and it gathers. You are learning its language, and it is learning yours.',
    designIntent: 'Play turning into conversation. Reward slowness: calm movement makes the flock more beautiful, never less.',
    engagementDistribution: { observer: 0, engager: 40, coCreator: 60, architect: 0 },
    presenceTypes: { mental: 50, emotional: 70, social: 40, embodied: 80, environmental: 90, active: 90 },
    realityPlanes: planes('VR', 'GR', 'BR'),
  },
  {
    id: 'peak', name: 'Peak', estimatedMinutes: 1.5,
    narrativeNotes: 'You become still and the flock closes in. It folds into a turning mandala, and your hands dissolve into the same lights. For a few breaths nothing marks where you stop and it begins. One long exhale, and everything goes quiet.',
    designIntent: 'Dissolve the border between self and flock. Awe through closeness and symmetry, not speed or brightness.',
    engagementDistribution: { observer: 30, engager: 20, coCreator: 50, architect: 0 },
    presenceTypes: { mental: 30, emotional: 100, social: 60, embodied: 100, environmental: 100, active: 20 },
    realityPlanes: planes('VR', 'GR', 'BR', 'CR'),
  },
  {
    id: 'integration', name: 'Integration', estimatedMinutes: 1.5,
    narrativeNotes: 'The flock drifts out and settles into a dawn sky as slow stars. Your hands return. One light comes back to your palm and stays as your real room fades in around it. The voice asks: what were you part of? A warm cup of tea is waiting.',
    designIntent: 'Return the participant gently and hand them one thing to keep. Leave silence for their own meaning.',
    engagementDistribution: { observer: 40, engager: 30, coCreator: 0, architect: 30 },
    presenceTypes: { mental: 80, emotional: 70, social: 50, embodied: 60, environmental: 60, active: 30 },
    realityPlanes: planes('PR', 'VR', 'MR', 'CR'),
  },
];

function framing(id: string, ownerId: string): CXDProject {
  return {
    ...createDefaultProject(id, 'Murmuration', ownerId),
    description: 'An eight-minute solo VR experience in which a flock of lights learns to move with your breath until you can no longer tell which of you is leading.',
    intentionCore: {
      projectName: 'Murmuration',
      mainConcept: 'A flock of lights gathers around your breath, learns your movement, and for a few moments becomes your body.',
      coreMessage: 'You are not separate from the patterns you move in.',
    },
    desiredChange: {
      insights: 'Order can appear without anyone being in charge. Slowing down gives you more influence, not less.',
      feelings: 'Curiosity, then tenderness, then awe. Quiet gratitude at the end.',
      states: 'Slow coherent breathing, absorbed attention, a softened sense of where the body ends.',
      knowledge: 'A murmuration has no leader. Each bird responds to a few neighbours, and the shape belongs to all of them.',
    },
    humanContext: {
      audienceNeeds: 'A safe first experience of self-dissolution that needs no VR skill, takes under ten minutes, and can be left at any moment.',
      audienceDesires: 'To feel awe, to feel connected, and to come away with something to talk about.',
      userRole: 'You begin as a host for one light, become a dance partner, and end as part of the flock.',
    },
    contextAndMeaning: {
      world: 'A wide dark plain between dusk and dawn. There is no ground detail, no other person and no object except light. The world moves around you; you are never carried through it.',
      story: 'One light trusts you. It calls the others. You learn to move together, forget who is leading, and then let them go.',
      magic: 'Your breath is the flock\'s heartbeat. Breathing in gathers, breathing out releases, and stillness lets it come close enough to become you.',
    },
    realityPlanesV2: [
      { code: 'VR', enabled: true, priority: 0, interfaceModality: 'Meta Quest 3, standalone, seated or standing in place, two controllers' },
      { code: 'GR', enabled: true, priority: 1, interfaceModality: 'A procedural flock driven by one set of parameters per stage. No generated images or AI calls while it runs' },
      { code: 'BR', enabled: true, priority: 2, interfaceModality: 'Breath, read from the small rise and fall of a controller resting on the belly. Falls back to a paced six breaths a minute' },
      { code: 'PR', enabled: true, priority: 3, interfaceModality: 'Round rug, dim warm room, scent vial, warm tea, one trained guide' },
      { code: 'CR', enabled: true, priority: 4, interfaceModality: 'An open question before and after, and silence at the peak' },
      { code: 'MR', enabled: true, priority: 5, interfaceModality: 'Passthrough fade in the last thirty seconds so one light lands in the real room. Falls back to a dawn sky' },
      { code: 'AR', enabled: false, priority: 6, interfaceModality: '' },
    ],
    sensoryDomains: { visual: 90, auditory: 80, haptic: 50, olfactory: 25, gustatory: 10 },
    presenceTypes: { mental: 55, emotional: 80, social: 35, embodied: 90, environmental: 75, active: 60 },
    experienceFlowDescription: 'One light, then hundreds, then thousands, then no difference between you and them, then one light again.',
    experienceFlowStages: STAGES,
    stateMapping: {
      cognitive: 'Absorbed, single-pointed attention. Inner commentary goes quiet.',
      emotional: 'Tenderness opening into awe.',
      somatic: 'Slow belly breathing, loose shoulders, a softened body edge.',
      relational: 'Being answered. Belonging to something that has no leader.',
    },
    traitMapping: {
      cognitive: 'Noticing patterns before trying to control them.',
      emotional: 'More trust in slowness and in letting go.',
      somatic: 'Returning to the belly breath as a way to settle.',
      relational: 'Sensing yourself as part of groups and living systems.',
    },
    wizardCompleted: true,
    framingCanvasPopulated: true,
    currentWizardStep: 0,
  };
}

// Answers for the reflection notes the framing step leaves open, by title.
const NOTE_ANSWERS: Record<string, string> = {
  'Design Incentives': 'The first time the lights answer a breath. The hush when the flock comes close. Leaving someone calmer than we found them.',
  Antivision: 'A screensaver. A game with a score. Anything loud, fast or flashing. A guided meditation that talks over the feeling.',
  'Signals of Success': 'Breathing slows by the end of Induction. People go still at the peak without being told to. They describe the flock as "we".',
  'Core Pain Points': 'Fear of motion sickness, of looking foolish, and of losing control.',
  Opportunities: 'Breath needs no tutorial. Stillness is something everyone can do.',
  'Narrative Motifs': 'One and many. Gathering and releasing. The cupped hand. Dusk and dawn.',
  Cognitive: 'Trigger: empty space with one thing to look at. Reinforce: ask "what did you notice first?"',
  Emotional: 'Trigger: the light responds before the participant expects it. Reinforce: name the feeling in one word afterwards.',
  Somatic: 'Trigger: controller on the belly, light swelling with the breath. Reinforce: teach the same breath without a headset.',
  Relational: 'Trigger: the flock leans toward an open hand. Reinforce: share one sentence with the next participant.',
};

// ─── Canvas content, authored in the assistant's element format ──────

const el = (
  kind: GeneratedElement['kind'], ref: string, x: number, y: number, width: number, height: number,
  rest: Partial<Omit<GeneratedElement, 'props'>> & { props?: Record<string, unknown> } = {},
): GeneratedElement => ({
  kind, ref, x, y, width, height,
  parentRef: rest.parentRef ?? null, label: rest.label ?? null, content: rest.content ?? null,
  tint: rest.tint ?? null, shapeType: rest.shapeType ?? null, hypercubeTags: rest.hypercubeTags ?? null,
  props: rest.props ? JSON.stringify(rest.props) : null,
});
const edge = (from: string, to: string, label: string | null = null, props?: Record<string, unknown>): GeneratedEdge =>
  ({ from, to, label, props: props ? JSON.stringify(props) : null });

const TOP = 3300;
const STAGE_W = 620;
const STAGE_GAP = 120;

interface StageScore { name: string; tint: GeneratedElement['tint']; see: string; hear: string; feel: string; do: string; next: string }
const SCORE: StageScore[] = [
  { name: 'Preparation', tint: 'sunset',
    see: 'One amber light at chest height. A faint horizon in deep plum.',
    hear: 'Wind, very low. A calm voice with captions.',
    feel: 'Belly controller gives one soft pulse when it is in place.',
    do: 'Cup the light. Rest the other controller on the belly.',
    next: 'Hand within 25 cm of the light for 3 seconds, or 60 seconds pass.' },
  { name: 'Induction', tint: 'rose',
    see: 'The light swells and dims. New lights arrive on each inhale and form a ring.',
    hear: 'A warm drone that opens with the inhale. A soft chime per new group.',
    feel: 'A slow swell in the belly controller that follows the breath.',
    do: 'Breathe. No instructions beyond the first sentence.',
    next: 'Six full breaths, or 90 seconds pass.' },
  { name: 'Journey', tint: 'ocean',
    see: 'Thousands of lights in long folding ribbons across the sky.',
    hear: 'Layered voices whose brightness follows how gathered the flock is.',
    feel: 'A light flutter in the hand the flock is leaning toward.',
    do: 'Reach, sweep, slow down. Fast movement scatters, slow movement gathers.',
    next: 'Ten seconds of stillness after two minutes, or 150 seconds pass.' },
  { name: 'Peak', tint: 'violet',
    see: 'The flock closes in and folds into a slow mandala. Hands become lights.',
    hear: 'All voices meet on one chord, then full silence after the long exhale.',
    feel: 'A heartbeat pulse that slows, then stops with the sound.',
    do: 'Nothing. Stillness deepens it.',
    next: 'One exhale longer than five seconds, or 90 seconds pass.' },
  { name: 'Integration', tint: 'emerald',
    see: 'Lights drift out and settle as stars over a dawn horizon. One returns to the palm.',
    hear: 'Wind again, birds far away, one spoken question.',
    feel: 'One soft pulse as the light lands.',
    do: 'Hold the light. Look around the real room.',
    next: 'Participant presses any button, or 90 seconds pass.' },
];

function stageScore(): { elements: GeneratedElement[]; edges: GeneratedEdge[] } {
  const elements: GeneratedElement[] = [
    el('text', 'score-title', 0, TOP, 1400, 60, { content: 'Stage score', tint: 'violet', props: { role: 'title' } }),
    el('text', 'score-cap', 0, TOP + 80, 1400, 30, { content: 'What the participant sees, hears, feels and does in each stage, and what moves them on.', props: { role: 'caption' } }),
  ];
  const edges: GeneratedEdge[] = [];
  SCORE.forEach((s, i) => {
    const x = i * (STAGE_W + STAGE_GAP);
    const y = TOP + 160;
    const c = `stage-${i}`;
    elements.push(el('container', c, x, y, STAGE_W, 760, { label: s.name, tint: s.tint, hypercubeTags: ['Sensory Domains', 'Presence Types'], props: { titled: true } }));
    const rows: [string, string][] = [['See', s.see], ['Hear', s.hear], ['Feel', s.feel], ['Do', s.do], ['Moves on when', s.next]];
    rows.forEach(([k, v], r) => elements.push(
      el('text', `${c}-${r}`, x + 32, y + 90 + r * 130, STAGE_W - 64, 100, { parentRef: c, content: `${k}: ${v}` }),
    ));
    if (i > 0) edges.push(edge(`stage-${i - 1}`, c, null, { gradientName: 'violet', thickness: 3 }));
  });
  return { elements, edges };
}

/** One row per stage. The spec compiler turns this into numbers an engine can use. */
export const PARAMETER_ROWS: string[][] = [
  ['Stage', 'Lights', 'Radius m', 'Cohesion', 'Speed', 'Turbulence', 'Fold', 'Body blend', 'Held light', 'Colour near', 'Colour far'],
  ['Preparation', '1', '0.6', '1', '0.05', '0', '0', '0', '1', '#FFC27A', '#241233'],
  ['Induction', '1600', '1.6', '0.8', '0.15', '0.15', '0', '0', '1', '#FFB38A', '#6B2C6E'],
  ['Journey', '16000', '7', '0.45', '0.6', '0.7', '0', '0', '0', '#7FE3FF', '#5B4BE0'],
  ['Peak', '16000', '2.2', '0.95', '0.2', '0.1', '1', '1', '0', '#FFE9C7', '#B45CFF'],
  ['Integration', '3000', '18', '0.1', '0.04', '0.2', '0', '0', '1', '#FFB27A', '#4A78B8'],
];

export const SOUND_ROWS: string[][] = [
  ['Stage', 'Drone Hz', 'Voices', 'Haptic'],
  ['Preparation', '55', '0', '0.1'],
  ['Induction', '110', '1', '0.4'],
  ['Journey', '110', '4', '0.25'],
  ['Peak', '110', '4', '0.6'],
  ['Integration', '55', '0', '0.1'],
];

function buildSheets(): { elements: GeneratedElement[]; edges: GeneratedEdge[] } {
  const y = TOP + 1040;
  const y2 = y + 620;
  const y3 = y2 + 900;
  const elements: GeneratedElement[] = [
    el('text', 'param-title', 0, y, 1400, 50, { content: 'Flock parameters', tint: 'ocean', props: { role: 'heading' } }),
    el('table', 'param-table', 0, y + 80, 1900, 400, { hypercubeTags: ['Sensory Domains'], props: { cells: PARAMETER_ROWS, headerRow: true } }),

    el('text', 'cue-title', 2040, y, 1400, 50, { content: 'Guide cue sheet', tint: 'sunset', props: { role: 'heading' } }),
    el('table', 'cue-table', 2040, y + 80, 1500, 320, {
      hypercubeTags: ['Reality Planes', 'Sensory Domains'],
      props: { headerRow: true, cells: [
        ['Moment', 'Sense', 'What the guide does'],
        ['Before the headset', 'Olfactory', 'Open the pine and wet earth vial one metre away'],
        ['Preparation', 'Haptic', 'Check the belly controller is resting comfortably'],
        ['Peak', 'Auditory', 'Stay silent and still. Do not touch the participant'],
        ['After the headset', 'Gustatory', 'Offer warm tea. Wait before asking anything'],
      ] },
    }),

    el('text', 'sound-title', 3680, y, 1000, 50, { content: 'Sound and touch', tint: 'rose', props: { role: 'heading' } }),
    el('table', 'sound-table', 3680, y + 80, 800, 400, { hypercubeTags: ['Sensory Domains'], props: { cells: SOUND_ROWS, headerRow: true } }),

    // How the flock decides what to do
    el('text', 'logic-title', 0, y2, 1400, 50, { content: 'How the flock listens', tint: 'glacier', props: { role: 'heading' } }),
    el('shape', 'l-breath', 0, y2 + 200, 240, 110, { content: 'Breath signal 0 to 1', tint: 'rose', shapeType: 'pill', props: { look: 'filled' } }),
    el('shape', 'l-found', 400, y2 + 165, 240, 180, { content: 'Breath found?', tint: 'glacier', shapeType: 'diamond' }),
    el('shape', 'l-paced', 400, y2 + 480, 240, 110, { content: 'Paced breath, 6 a minute', tint: 'glacier', shapeType: 'rectangle' }),
    el('shape', 'l-swell', 800, y2 + 200, 240, 110, { content: 'Inhale gathers, exhale releases', tint: 'rose', shapeType: 'rectangle' }),
    el('shape', 'l-hand', 1200, y2 + 165, 240, 180, { content: 'Hand speed over 1 m/s?', tint: 'ocean', shapeType: 'diamond' }),
    el('shape', 'l-scatter', 1200, y2 + 480, 240, 110, { content: 'Scatter, regather in 4 s', tint: 'sunset', shapeType: 'rectangle' }),
    el('shape', 'l-lean', 1600, y2 + 200, 240, 110, { content: 'Lean toward the open hand', tint: 'ocean', shapeType: 'rectangle' }),
    el('shape', 'l-still', 2000, y2 + 165, 240, 180, { content: 'Still for 10 s?', tint: 'violet', shapeType: 'diamond' }),
    el('shape', 'l-merge', 2400, y2 + 200, 240, 110, { content: 'Flock and body merge', tint: 'violet', shapeType: 'pill', props: { look: 'filled' } }),

    // Look and feel
    el('container', 'look', 0, y3, 1500, 760, { label: 'Look and feel', tint: 'violet', hypercubeTags: ['Meaning Architecture'], props: { titled: true } }),
    ...['#241233', '#6B2C6E', '#FFC27A', '#7FE3FF', '#5B4BE0', '#B45CFF', '#FFE3B0'].map((hex, i) =>
      el('shape', `sw-${i}`, 40 + i * 150, y3 + 90, 120, 120, { parentRef: 'look', content: hex, shapeType: 'circle', props: { fontSize: 12 } })),
    el('text', 'look-1', 40, y3 + 250, 660, 120, { parentRef: 'look', content: 'Lights are soft and round, never sharp. Near lights are warm, far lights are cool. Overlap builds glow slowly and never reaches flat white.' }),
    el('text', 'look-2', 760, y3 + 250, 660, 120, { parentRef: 'look', content: 'Motion follows curves, never straight lines. Neighbours turn in waves, so a change is seen travelling through the flock.' }),
    el('image', 'frame-1', 40, y3 + 400, 420, 300, { parentRef: 'look', label: 'Frame 1', props: { storyboard: true, description: 'One light in a cupped hand at dusk' } }),
    el('image', 'frame-2', 500, y3 + 400, 420, 300, { parentRef: 'look', label: 'Frame 2', props: { storyboard: true, description: 'Ribbons of light folding across the sky' } }),
    el('image', 'frame-3', 960, y3 + 400, 420, 300, { parentRef: 'look', label: 'Frame 3', props: { storyboard: true, description: 'Hands dissolving into the mandala' } }),

    // Safety
    el('container', 'safety', 1640, y3, 1000, 760, { label: 'Safety', tint: 'sunset', hypercubeTags: ['Core'], props: { titled: true } }),
    ...[
      'The camera never moves on its own. Only the participant\'s head moves the view.',
      'No flashing. Brightness changes take at least one second.',
      'Exit is always available: hold both grips for two seconds, or take the headset off.',
      'Lights never pass through the face. Keep a 40 cm clear zone around the head.',
      'Do not offer to people with photosensitive epilepsy, or to anyone feeling unwell. The guide asks first.',
    ].map((t, i) => el('text', `safe-${i}`, 1680, y3 + 90 + i * 120, 920, 90, { parentRef: 'safety', content: t })),
    el('line', 'rule', 1680, y3 + 700, 920, 20, { parentRef: 'safety', props: { gradientName: 'sunset', widthPx: 2 } }),
    el('link', 'boids', 2780, y3, 420, 200, { label: 'Boids by Craig Reynolds', content: 'The original flocking model', hypercubeTags: ['Meaning Architecture'], props: { url: 'https://www.red3d.com/cwr/boids/', linkMode: 'bookmark' } }),
  ];
  const edges: GeneratedEdge[] = [
    edge('l-breath', 'l-found'), edge('l-found', 'l-swell', 'yes'), edge('l-found', 'l-paced', 'no', { lineStyle: 'dashed' }),
    edge('l-paced', 'l-swell'), edge('l-swell', 'l-hand'), edge('l-hand', 'l-lean', 'no'), edge('l-hand', 'l-scatter', 'yes', { lineStyle: 'dashed' }),
    edge('l-scatter', 'l-lean'), edge('l-lean', 'l-still'), edge('l-still', 'l-merge', 'yes'),
  ];
  return { elements, edges };
}

const TASKS: { key: string; title: string; description: string; after: string[]; hours: number; type: 'Design' | 'Dev' | 'Research' }[] = [
  { key: 'flock', title: 'Build the flock', description: 'One flock driven by the parameter table', after: [], hours: 8, type: 'Dev' },
  { key: 'stages', title: 'Sequence the five stages', description: 'Blend parameters between stages over eight seconds', after: ['flock'], hours: 6, type: 'Dev' },
  { key: 'breath', title: 'Read breath from the belly controller', description: 'With the paced fallback', after: ['flock'], hours: 6, type: 'Dev' },
  { key: 'sound', title: 'Compose the drone and voices', description: 'Brightness follows cohesion', after: ['stages'], hours: 8, type: 'Design' },
  { key: 'safety', title: 'Check comfort and exit on a headset', description: 'Every line in the Safety frame', after: ['stages', 'breath'], hours: 3, type: 'Research' },
  { key: 'playtest', title: 'Playtest with five people', description: 'Compare with Signals of Success', after: ['sound', 'safety'], hours: 5, type: 'Research' },
];

function taskCards(): CanvasElement[] {
  const ids = new Map(TASKS.map((t) => [t.key, crypto.randomUUID()]));
  return TASKS.map((t, i): FreeformElement => ({
    id: ids.get(t.key)!, type: 'freeform', cardType: 'task',
    x: i * 380, y: TOP + 3500, width: 320, height: 460, zIndex: 1, boardId: null, surface: 'canvas',
    content: `${t.title}\n${t.description}`, noteTitle: t.title,
    taskMetadata: {
      isActionable: true, status: 'not_started', priority: i < 3 ? 'high' : 'medium', taskType: t.type,
      description: t.description, estimatedHours: t.hours,
      dependencies: t.after.map((k) => ({ taskId: ids.get(k)!, type: 'finish-to-start' as const })),
    },
  }));
}

// Notes placed inside the nested boards the framing step creates.
const BOARD_NOTES: Record<string, string> = {
  'Virtual Reality': 'Quest 3 standalone at 72 frames a second. The flock is the only heavy thing on screen.',
  'Generative Reality': 'Every light\'s position comes from one function of its number, the time and the stage parameters, so each engine can reproduce it.',
  'Biological Reality': 'Smooth the controller height over half a second and normalise it to the last three breaths.',
  'Physical Reality': 'Rug marks the centre. Keep one metre clear on all sides.',
  'Cognitive Reality': 'Before: "What are you part of?" After: the same question.',
  'Mixed Reality': 'Fade passthrough in over ten seconds, starting from the floor.',
  Visual: 'Warm near, cool far. Never flat white.',
  Auditory: 'Drone, four voices, wind, one spoken voice. Real silence at the peak.',
  Haptic: 'Belly swell, hand flutter, heartbeat, one landing pulse.',
  Olfactory: 'Wet earth and pine, before the headset goes on.',
  Gustatory: 'Warm unsweetened tea, after.',
  'Persona 1': 'Marta, 34, curious and new to VR. Worried about feeling sick.',
  'Persona 2': 'Theo, 52, long-time meditator. Suspicious of headsets.',
};

export function buildMurmurationProject(id = 'murmuration', ownerId = 'example'): CXDProject {
  const project = framing(id, ownerId);

  const seeded = framingToCanvas(project, { x: 0, y: 120 });
  const answered = seeded.elements.map((e): CanvasElement =>
    e.type === 'freeform' && e.noteTitle && NOTE_ANSWERS[e.noteTitle]
      ? { ...e, noteBody: NOTE_ANSWERS[e.noteTitle] } : e);

  const score = stageScore();
  const sheets = buildSheets();
  const a = generatedToCanvas(score.elements, score.edges);
  const b = generatedToCanvas(sheets.elements, sheets.edges);

  const boards = answered.filter((e): e is BoardElement => e.type === 'board');
  const now = project.createdAt;
  const boardRecords: CanvasBoard[] = boards.map((e) => ({
    id: e.childBoardId, parentBoardId: null, title: e.title, nodes: [], edges: [], createdAt: now, updatedAt: now,
  }));
  const boardNotes = boards.filter((e) => BOARD_NOTES[e.title]).map((e): FreeformElement => ({
    id: crypto.randomUUID(), type: 'freeform', cardType: 'note', content: '', noteTitle: e.title, noteBody: BOARD_NOTES[e.title],
    x: 0, y: 0, width: 300, height: 320, zIndex: 1, boardId: e.childBoardId, surface: 'canvas',
    style: { bgColor: 'linear-gradient(135deg, #1A1230 0%, #2B1C52 100%)', textColor: '#ffffff' },
  }));

  const elements = [...answered, ...a.elements, ...b.elements, ...taskCards(), ...boardNotes];
  const edges: CanvasEdge[] = [...seeded.edges, ...a.edges, ...b.edges];
  return { ...project, canvasLayout: { elements, edges, boards: boardRecords } };
}
