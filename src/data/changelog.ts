export interface ChangelogEntry {
  version: string;
  date: string;
  isLatest?: boolean;
  changes: {
    category: 'feature' | 'improvement' | 'bugfix' | 'breaking';
    description: string;
  }[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.7.0',
    date: 'December 31, 2026',
    isLatest: true,
    changes: [
      {
        category: 'feature',
        description: 'Find connections: in the Map, open a face and the assistant asks, one question at a time, how each element serves your core. It never answers for you. What you keep, in your own words, becomes the connection',
      },
      {
        category: 'feature',
        description: 'Finding a connection now shows the whole element, your core, and what your reason adds to it. Open the Core to read all your reasons together',
      },
      {
        category: 'feature',
        description: 'Click an edge of the cube to see what two faces share and how they shape each other. This replaces Edge Resonance',
      },
      {
        category: 'improvement',
        description: 'Turn the cube right away: drag it, scroll to zoom, and click a face to open it. The Explore button is gone',
      },
      {
        category: 'improvement',
        description: 'The Map has more room for the cube. The assistant and its suggestions sit under it, and the stages run along the top with how much of each is designed',
      },
      {
        category: 'bugfix',
        description: 'The upgrade window opens in the middle of the screen, on every page',
      },
      {
        category: 'feature',
        description: 'Speak instead of typing: a microphone in the assistant and in Find connections turns what you say into text, in browsers that support it',
      },
      {
        category: 'improvement',
        description: 'A tag or a connector to the core now shows as a faint, dashed line until you say why. If your core changes, the Map asks whether your reasons still hold',
      },
      {
        category: 'bugfix',
        description: 'Experience elements on the canvas are no longer counted, or shown, as elements of the face they open',
      },
      {
        category: 'feature',
        description: 'Generate images on the canvas: describe one inside an image element, or change an image you already have with a prompt. Choose the model, shape and number of images, add up to four references, and let it draw on your own design. An image uses 5 to 8 credits',
      },
      {
        category: 'feature',
        description: 'Remove the background of any image on the canvas in one click, or generate images with a transparent background from the start. The frame closes in on the subject, and Reset image opens it again',
      },
      {
        category: 'improvement',
        description: 'Cyberdelic Assistant now runs on Claude for everyone, on every plan. There is no model to choose any more, and a chat message uses 1 credit',
      },
      {
        category: 'feature',
        description: 'Use your own Claude key: add it in Settings, under AI, and the assistant runs on your Anthropic account without using credits. Google and OpenAI keys do the same for images (Pro and Lifetime)',
      },
      {
        category: 'improvement',
        description: 'When the assistant can\'t answer, it says why and what to do about it, and gives the credits back',
      },
      {
        category: 'improvement',
        description: 'Canvas changes have their own per-minute limit, twice as high as before',
      },
    ],
  },
  {
    version: '1.6.0',
    date: 'November 1, 2026',
    changes: [
      {
        category: 'feature',
        description: 'Frameworks: a new tab in Templates with 12 guided methods for thinking, ideating, planning, shipping, marketing, distributing and selling experiences. Each one explains what it is, when to use it and how to run it, builds a canvas with numbered step cards, and the Canvas Assistant coaches inside it',
      },
      {
        category: 'feature',
        description: 'Iceberg Model, How Might We + Crazy 8s and the Impact–Effort Matrix are free. The rest are Pro, and every explainer is readable on any plan',
      },
      {
        category: 'bugfix',
        description: 'Canvases created from the Templates page now always save to your account, and free plan canvas limits apply there too',
      },
      {
        category: 'bugfix',
        description: 'Inserting a template on a canvas with content now places it beside your work instead of on top of it',
      },
      {
        category: 'bugfix',
        description: 'The upgrade prompt now opens in front of the template picker, so it can be clicked',
      },
    ],
  },
  {
    version: '1.5.0',
    date: 'October 11, 2026',
    changes: [
      {
        category: 'feature',
        description: 'Canvas Assistant (beta) — describe what you need and the assistant draws it as a real diagram: flows, loops, mind maps, spines, tables, quadrants and more. It can also rename, restyle, tag, group, connect and delete what is already on the board, turn notes into Plan tasks, and review your canvas with comments pinned where work is needed. You always see a preview before anything changes',
      },
      {
        category: 'feature',
        description: 'Pick the form before anything is drawn — the assistant proposes the diagram forms that fit your request, with a recommendation in front, and select-and-rework redraws a selection while keeping its content and tags. Tidy, connect and redraw tools for a selection use no credits',
      },
      {
        category: 'feature',
        description: 'Export the board or just a selection as PNG, JPEG or a vector PDF with sharp, selectable text, or copy it as an image ready to paste into an AI chat (Ctrl/Cmd + Shift + E)',
      },
      {
        category: 'feature',
        description: 'Gradient editor in every colour menu — linear and radial gradients with draggable stops, opacity, angle and centre, plus saved gradients you can reuse as swatches anywhere',
      },
      {
        category: 'feature',
        description: 'Premium shapes and one text editor — rich text inside shapes, 25 fonts, connectors that end on a shape\'s real outline, a quick colour fan after placing an element, and a 280-emoji picker for notes and documents',
      },
      {
        category: 'feature',
        description: 'Groups you can drill into (Ctrl/Cmd + G to group, click again to select inside), a compact selection toolbar, one Align menu with distribute, focus mode (Ctrl/Cmd + .) and a pinned inbox note',
      },
      {
        category: 'feature',
        description: 'Free plan now gates capacity instead of features — every Plan view and the Quickstart templates are unlocked on Free, with 1 canvas, 100 objects and 25 AI credits a month',
      },
      {
        category: 'feature',
        description: 'Teams of up to 5 collaborators per canvas on Pro and Lifetime (was 3), with smoother live cursors while following a teammate',
      },
      {
        category: 'improvement',
        description: 'Dashboard — your cover image now runs edge to edge behind the navigation bar, projects are larger in a two-column grid, and the right column always shows an overview of the selected project (your most recent canvas by default) with tasks, hypercube balance, roadmap and OKRs. Tutorials and the Changelog live in the navbar, and a project\'s cover can be repositioned from its overview',
      },
      {
        category: 'improvement',
        description: 'Hypercube Map — a larger cube, hover a face to preview it with an info card, face-coloured tag icons, and a smoother transition when you select a face. A tag badge on every canvas element replaces the toolbar tag button',
      },
      {
        category: 'improvement',
        description: 'Canvas comments glow violet and their thread panel sits above connector lines; toolbar menus stay clear of the element you are editing at any zoom; rename a board by double-clicking its breadcrumb',
      },
      {
        category: 'improvement',
        description: 'Faster, lighter projects — pasted images are stored as files instead of inside the project, so the dashboard and large canvases load quicker',
      },
      {
        category: 'bugfix',
        description: 'Fixed edits being silently reverted on load and edits made mid-save being dropped, and the canvas now waits for the project to load before showing',
      },
      {
        category: 'bugfix',
        description: 'Fixed reordering Experience Flow stages breaking the canvas, a crash when duplicating a multi-selection, duplicate connectors from a single drag, and shapes whose text could only be edited once',
      },
      {
        category: 'bugfix',
        description: 'Fixed containers stretching to fit far-away elements, text boxes jittering while typing, and display fonts not loading in production',
      },
    ],
  },
  {
    version: '1.4.0',
    date: 'July 22, 2026',
    isLatest: false,
    changes: [
      {
        category: 'feature',
        description: '22 redesigned templates — one for every experience element (Intention Core, Meaning Architecture, Desired Change, Human Context, Reality Planes, Sensory Domains, Presence Types, State & Trait Mapping, Experience Flow) plus personas, storyboards, UX flows, journeys, moodboards, campaigns and more. Every template is a real composition: tinted zones with guidance captions, curved gradient connectors, hexagon portals, and pre-styled cards you edit instead of blank boxes',
      },
      {
        category: 'feature',
        description: 'Multilayer templates — hexagon portals inside a template open onto their own ready-made layouts. Double-click Storyboard for a shot sequence, Moodboard for a reference wall, Research for an evidence shelf, or a Persona for a full persona sheet',
      },
      {
        category: 'feature',
        description: 'AI Composer is back — finish the framing wizard and let AI read your answers to pick and set up the best-fitting template for your project, then frame the canvas onto it',
      },
      {
        category: 'feature',
        description: 'Storyboard cards — turn any image into a framed storyboard cell with a caption, drag the image to reframe its focal point, resize the caption, and restyle the border, background and text (including gradients) from one colour editor',
      },
      {
        category: 'feature',
        description: 'Tables on the canvas — full grids with per-cell, row, column and table-wide colours and gradients, drag-to-resize rows and columns, reorderable rows and columns, and cells that grow to fit their text as you type',
      },
      {
        category: 'feature',
        description: 'Draw a container around existing elements to capture them, drop many elements into a board at once and choose whether to keep their arrangement or distribute them, and alt-drag a whole selection to duplicate it',
      },
      {
        category: 'feature',
        description: 'AI insights on the dashboard — generate a summary of any experience plus prioritized recommendations, alongside task status, roadmap progress and OKRs',
      },
      {
        category: 'feature',
        description: 'Export & Deliverables hub, plus templates now reachable from both the navbar and the account menu',
      },
      {
        category: 'improvement',
        description: 'Canvas polish — a level-of-detail dot grid that stays crisp at any zoom with a three-state toggle, connectors that inherit the colour of the flow they extend, element menus that open beside what you are editing instead of covering it, and a bigger scrollable emoji picker',
      },
      {
        category: 'improvement',
        description: 'Cleaner save indicator, note cards that can hide their title, side panels centred at any window height, and a dashboard preview that fits its grid',
      },
      {
        category: 'bugfix',
        description: 'Fixed containers resizing themselves when merely clicked, template connector lines being left behind when moving a whole template, cropped images stretching instead of filling their frame, and Delete removing a shape\'s text instead of the shape',
      },
    ],
  },
  {
    version: '1.3.0',
    date: 'July 10, 2026',
    isLatest: false,
    changes: [
      {
        category: 'feature',
        description: 'Master Plan Database (Pro) — a cross-project task cockpit with Table, Kanban, List, Timeline, Calendar, and Roadmap views over every task across every canvas you own or collaborate on',
      },
      {
        category: 'feature',
        description: 'Master Plan tasks are now fully editable — inline status/priority edits, drag-and-drop between Kanban columns, and a task detail panel that opens on click in any view, all writing safely back into the source project',
      },
      {
        category: 'feature',
        description: 'Master Plan Timeline uses the same Gantt chart as the single-project Plan tab, with drag-to-reschedule and dependencies; Roadmap shows every version across every project with its linked tasks',
      },
      {
        category: 'feature',
        description: 'AI-drafted canvas elements and AI-suggested Hypercube tags, both reviewed before they touch your canvas',
      },
      {
        category: 'feature',
        description: 'Wizard answers now populate the canvas as a hub-and-satellite layout of real Experience Block cards, boards, and notes instead of flat text containers, with text boxes that grow to fit their content',
      },
      {
        category: 'improvement',
        description: 'Dashboard redesign — profile stats and quick actions moved inline as compact squares, Experience Maps grid widened to 4 columns, and selecting a project now opens an in-grid overview panel with progress and a sensory-signature chart',
      },
      {
        category: 'bugfix',
        description: 'Hypercube Map — corrected the minimap so the selected face lands on the front of the cube, and removed a flicker during rotation',
      },
      {
        category: 'bugfix',
        description: 'Fixed a "Maximum update depth exceeded" crash that could occur right after completing the wizard',
      },
    ],
  },
  {
    version: '1.2.0',
    date: 'April 19, 2026',
    isLatest: false,
    changes: [
      {
        category: 'feature',
        description: 'Production-ready security hardening — rate limiting on auth endpoints, CSP headers, input validation, and cookie security',
      },
      {
        category: 'feature',
        description: 'SEO overhaul — Open Graph and Twitter Card tags, dynamic social previews for shared canvases, robots.txt, sitemap, JSON-LD structured data',
      },
      {
        category: 'feature',
        description: 'Error boundaries on all routes — graceful error recovery with retry buttons instead of white screens',
      },
      {
        category: 'feature',
        description: 'Environment validation at startup — clear error messages when required config is missing',
      },
      {
        category: 'feature',
        description: 'PWA manifest — app is now installable on mobile devices',
      },
      {
        category: 'feature',
        description: 'Vercel Speed Insights integration for performance monitoring',
      },
      {
        category: 'feature',
        description: 'Connector tag inheritance — elements spawned from connector drop menu now inherit parent hypercube tags',
      },
      {
        category: 'improvement',
        description: 'Dashboard loads significantly faster — lightweight project listing query excludes heavy canvas data',
      },
      {
        category: 'improvement',
        description: 'Canvas auto-save optimized — lightweight change detection replaces expensive full-project serialization',
      },
      {
        category: 'improvement',
        description: 'All images now use Next.js Image component for automatic optimization and lazy loading',
      },
      {
        category: 'improvement',
        description: 'Landing page is now statically generated for faster load times and better SEO',
      },
      {
        category: 'improvement',
        description: 'Unified loading screen with tesseract animation across all canvas loading states',
      },
      {
        category: 'improvement',
        description: 'Per-page metadata with unique titles and descriptions for every route',
      },
      {
        category: 'improvement',
        description: 'Stripe webhook hardened with idempotency checks to prevent duplicate credit additions',
      },
      {
        category: 'improvement',
        description: 'Request timeouts on all external calls — Stripe 10s, emails 5s, AI chat 60s',
      },
      {
        category: 'improvement',
        description: 'Mobile dialog overflow fix — dialogs no longer exceed viewport on small screens',
      },
      {
        category: 'bugfix',
        description: 'Fixed canvas zoom freeze — wheel event handler now uses zero-dependency pattern that never detaches',
      },
      {
        category: 'bugfix',
        description: 'Fixed XSS vulnerability in canvas note innerHTML assignments',
      },
      {
        category: 'bugfix',
        description: 'Fixed Stripe checkout redirecting to localhost instead of production domain',
      },
      {
        category: 'bugfix',
        description: 'Fixed right-click note cards spawning at incorrect 200x150 size instead of standard 300x300',
      },
      {
        category: 'bugfix',
        description: 'Fixed tour overlay crash when target elements are missing during dynamic component loading',
      },
      {
        category: 'bugfix',
        description: 'Fixed collaborator projects failing to open due to RLS permissions on direct fetch',
      },
      {
        category: 'bugfix',
        description: 'Fixed browser back button causing full page reloads instead of SPA navigation',
      },
      {
        category: 'bugfix',
        description: 'Removed ~50 debug console.log statements from production client code',
      },
    ],
  },
  {
    version: '1.1.0',
    date: 'February 18, 2026',
    isLatest: false,
    changes: [
      {
        category: 'feature',
        description: 'Subtask creation on Enter — pressing Enter inside a Task Note automatically creates a new subtask',
      },
      {
        category: 'feature',
        description: 'Multi-selection bounding box with proportional resize and optional non-uniform scaling',
      },
      {
        category: 'feature',
        description: 'Group context menu with alignment tools (left, center, right, top, middle, bottom)',
      },
      {
        category: 'feature',
        description: 'Shift+click multi-select — holding Shift and clicking elements adds them to group selection',
      },
      {
        category: 'improvement',
        description: 'Subtask text wrapping — text that exceeds available width now wraps instead of clipping',
      },
      {
        category: 'improvement',
        description: 'Canvas breadcrumbs relocated to navigation bar for cleaner layout',
      },
      {
        category: 'improvement',
        description: 'Image resize now fits content properly instead of cropping',
      },
      {
        category: 'improvement',
        description: 'Inbox blinking animation refined to 3 seconds with light purple color',
      },
      {
        category: 'improvement',
        description: 'Group bounding box drag — clicking anywhere inside the box now moves entire group',
      },
      {
        category: 'bugfix',
        description: 'Fixed Copy shortcut conflict that interfered with C shortcut on cards',
      },
      {
        category: 'bugfix',
        description: 'Fixed Framing Wizard "Explore Map" button navigation in last step',
      },
      {
        category: 'bugfix',
        description: 'Fixed "Create First Version" button not working in Versions view',
      },
      {
        category: 'bugfix',
        description: 'Fixed multi-group alignment tool icons rendering incorrectly',
      },
      {
        category: 'bugfix',
        description: 'Fixed infinite render loop when dropping inbox items on canvas',
      },
    ],
  },
  {
    version: '1.0.0',
    date: 'February 16, 2026',
    isLatest: false,
    changes: [
      {
        category: 'feature',
        description: 'New weighted credit system with per-model pricing',
      },
      {
        category: 'feature',
        description: 'Comprehensive Settings modal with 5 tabs (General, AI, Canvas, Account, About)',
      },
      {
        category: 'feature',
        description: 'BYOK (Bring Your Own Keys) for Pro and Lifetime users',
      },
      {
        category: 'feature',
        description: 'Support for AI models across 3 providers (Anthropic, Google, Moonshot)',
      },
      {
        category: 'feature',
        description: 'Claude Opus 4.6 now available for Pro and Lifetime users',
      },
      {
        category: 'improvement',
        description: 'Updated pricing: Pro $20/mo, Lifetime $399 one-time',
      },
      {
        category: 'improvement',
        description: 'Enhanced responsive design for 4K monitors across all views',
      },
      {
        category: 'improvement',
        description: 'Streamlined settings with persistent preferences via localStorage',
      },
      {
        category: 'improvement',
        description: 'Language selector now supports English, Spanish, German, and French',
      },
      {
        category: 'improvement',
        description: 'Default view preference for canvas, map, or plan view on load',
      },
    ],
  },
  {
    version: '0.9.0',
    date: 'January 2026',
    changes: [
      {
        category: 'feature',
        description: 'Plan View with Kanban boards, table, timeline, and calendar views',
      },
      {
        category: 'feature',
        description: 'Hypercube Map 3D visualization with face tagging',
      },
      {
        category: 'feature',
        description: 'Real-time collaboration with cursor tracking and presence indicators',
      },
      {
        category: 'feature',
        description: 'Task inbox and notes system with drag-and-drop',
      },
      {
        category: 'feature',
        description: 'Experience Flow stages with reality plane toggles',
      },
      {
        category: 'improvement',
        description: 'Enhanced Framing Wizard with 11 steps across 6 phases',
      },
      {
        category: 'improvement',
        description: 'Reality Planes V2 with drag-and-drop reordering',
      },
    ],
  },
  {
    version: '0.8.0',
    date: 'December 2025',
    changes: [
      {
        category: 'feature',
        description: 'Infinite canvas with boards and nested containers',
      },
      {
        category: 'feature',
        description: 'Framing Wizard for guided experience design',
      },
      {
        category: 'feature',
        description: 'Reality Planes, Sensory Domains, and Presence Types framework',
      },
      {
        category: 'feature',
        description: 'State and Trait Mapping with quadrant system',
      },
      {
        category: 'feature',
        description: 'Project sharing with read-only tokens',
      },
      {
        category: 'improvement',
        description: 'Canvas navigation with pan and zoom',
      },
    ],
  },
  {
    version: '0.7.0',
    date: 'November 2025',
    changes: [
      {
        category: 'feature',
        description: 'Initial beta release',
      },
      {
        category: 'feature',
        description: 'User authentication with Supabase',
      },
      {
        category: 'feature',
        description: 'Project creation and management',
      },
      {
        category: 'feature',
        description: 'Basic canvas with freeform cards',
      },
    ],
  },
];

export function getLatestVersion(): ChangelogEntry {
  return CHANGELOG.find(entry => entry.isLatest) || CHANGELOG[0];
}

export function getCategoryColor(category: ChangelogEntry['changes'][0]['category']): string {
  switch (category) {
    case 'feature':
      return 'text-green-400 bg-green-500/20 border-green-500/30';
    case 'improvement':
      return 'text-blue-400 bg-blue-500/20 border-blue-500/30';
    case 'bugfix':
      return 'text-orange-400 bg-orange-500/20 border-orange-500/30';
    case 'breaking':
      return 'text-red-400 bg-red-500/20 border-red-500/30';
    default:
      return 'text-gray-400 bg-gray-500/20 border-gray-500/30';
  }
}

export function getCategoryLabel(category: ChangelogEntry['changes'][0]['category']): string {
  switch (category) {
    case 'feature':
      return 'New';
    case 'improvement':
      return 'Improved';
    case 'bugfix':
      return 'Fixed';
    case 'breaking':
      return 'Breaking';
    default:
      return 'Change';
  }
}
