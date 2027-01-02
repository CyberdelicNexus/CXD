'use client';

import { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import DashboardNavbar from '@/components/dashboard-navbar';
import { ShimmerGrid } from '@/components/ui/shimmer-grid';
import {
  ChevronRight,
  BookOpen,
  LayoutDashboard,
  Compass,
  Layout,
  Layers,
  ClipboardList,
  Users,
  Share2,
  Sparkles
} from 'lucide-react';

interface DocSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

const docSections: DocSection[] = [
  {
    id: 'introduction',
    title: 'Introduction',
    icon: <BookOpen className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Welcome to the Cyberdelic Design Canvas (CXD)</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Cyberdelic Design Canvas is a comprehensive spatial tool for designing meaningful experiences.
            Whether you're creating immersive installations, therapeutic journeys, interactive performances, or any experience
            meant to transform participants, CXD Canvas helps you organize complex variables and communicate your vision.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">What is CXD?</h2>
          <div className="text-white/60 mb-4 leading-relaxed space-y-4">
            <p>
              CXD is a methodology and framework for designing experiences that produce specific <strong className="text-white">states</strong> (temporary conditions)
              and integrate them into lasting <strong className="text-white">traits</strong> (permanent transformations).
            </p>

            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <p className="text-sm text-white/70">
                <strong className="text-violet-300">Example:</strong> A meditation retreat might design for the <em>state</em> of deep relaxation during sessions,
                with the goal of cultivating the <em>trait</em> of sustained emotional regulation that participants carry into daily life.
              </p>
            </div>
            <p>
              It is a coherent design system to architect meaningful experiences between code and consciousness.
            </p>

            <p>
              It Draws from ontological design, learning experience design, integral psychology, context engineering, hyper-reality design, and humane technology design principles.
            </p>
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <p className="text-sm text-white/70">
                <strong className="text-violet-300">it embodies a core cybernetic principle: we shape our realities through feedback loops that, in turn, shape us back.</strong>

              </p>
            </div>
          </div>

        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">The Four Views</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            CXD Canvas provides four interconnected views for designing your experience:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-2">1. Framing (Wizard)</h3>
              <p className="text-sm text-white/60">Define your experience's intention, audience, and transformation goals through an 11-step guided process.</p>
            </div>
            <div className="p-4 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <h3 className="font-semibold text-white mb-2">2. Canvas</h3>
              <p className="text-sm text-white/60">An infinite spatial workspace where you create, connect, and organize all elements of your experience design.</p>
            </div>
            <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-white mb-2">3. Map (Hypercube)</h3>
              <p className="text-sm text-white/60">A 3D visualization showing your design across 6 dimensions: Reality Planes, Sensory Domains, Presence Types, States, Traits, and Meaning.</p>
            </div>
            <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-white mb-2">4. Plan</h3>
              <p className="text-sm text-white/60">Transform your design into actionable tasks with Kanban boards, timelines, calendars, and tables.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Core Principles</h2>
          <ul className="space-y-4 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">1</div>
              <div>
                <strong className="text-white">Schema First, Expression Second</strong>
                <p className="text-sm mt-1">The CXD structure provides a consistent framework. Your creative freedom lives within this structure, ensuring nothing important is overlooked.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">2</div>
              <div>
                <strong className="text-white">States Lead to Traits</strong>
                <p className="text-sm mt-1">Every design choice should trace forward to lasting integration and transformation. Temporary states are stepping stones to permanent growth.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">3</div>
              <div>
                <strong className="text-white">Quantification Without Reductionism</strong>
                <p className="text-sm mt-1">Sliders and values reveal emphasis and balance, not absolute truth. Numbers help you see patterns, not define reality.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">4</div>
              <div>
                <strong className="text-white">Guidance Without Authority</strong>
                <p className="text-sm mt-1">The system asks better questions; it does not make decisions for you. You remain the author of your experience.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">5</div>
              <div>
                <strong className="text-white">Design Is Navigation</strong>
                <p className="text-sm mt-1">Users steer systems and shape experiences—they do not control outcomes. Design creates conditions for transformation, not guarantees.</p>
              </div>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Getting Started</h2>
          <ol className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">1</div>
              <span><strong className="text-white">Create a new project</strong> from your Dashboard by clicking "Create New Canvas"</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">2</div>
              <span><strong className="text-white">Complete the Framing wizard</strong> to establish your experience's foundation across 11 guided steps</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">3</div>
              <span><strong className="text-white">Build on the Canvas</strong> using cards, shapes, containers, and connections to map your experience</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">4</div>
              <span><strong className="text-white">Explore the Hypercube Map</strong> to see your design across all 6 dimensions and identify gaps</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">5</div>
              <span><strong className="text-white">Use Plan view</strong> to convert your design into actionable tasks and track execution</span>
            </li>
          </ol>
        </div>
      </div>
    )
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    icon: <LayoutDashboard className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Dashboard</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Dashboard is your home base in CXD Canvas. Here you can see every experience map you own or collaborate on,
            create new ones, personalise your profile, and reach the docs, tutorials, changelog and support.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Your Cover and Profile</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Your cover image runs edge to edge across the top of the page, behind the navigation bar. Your profile sits along its bottom edge:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Cover</strong> — Click the Cover button (top right of the image, just under the navigation bar) to upload a new cover image.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Reposition</strong> — Click Reposition, drag the image up or down, then click Done to save or Cancel to go back.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Profile Picture</strong> — Click your avatar to upload a profile photo.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Plan Badge</strong> — Shows your current plan (Free, Pro, Lifetime, or Beta Tester) next to your name.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Create New Canvas</strong> — The button on the right of the cover starts a new project.</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Your Experience Maps</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Your projects are displayed as large visual cards in a two-column grid that scrolls with the page. Each card shows:
          </p>
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Project Card Information</h3>
              <ul className="space-y-2 text-sm text-white/60">
                <li>• <strong className="text-white">Cover image</strong> — Visual thumbnail (or the CXD logo on a gradient if none is set)</li>
                <li>• <strong className="text-white">Project name and last modified date</strong></li>
                <li>• <strong className="text-white">Role badge</strong> — "Owner" (amber crown) or "Collaborator" (cyan users icon)</li>
                <li>• <strong className="text-white">Plan badge</strong> — On the Free plan, "Your canvas" marks the canvas you can edit; others are read-only</li>
              </ul>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Card Action Buttons (Bottom of Each Card)</h3>
              <ul className="space-y-2 text-sm text-white/60">
                <li>• <strong className="text-white">Image icon</strong> — Add or change the cover image (upload file or paste URL)</li>
                <li>• <strong className="text-white">User+ icon</strong> — Invite collaborators (Pro feature, owner only)</li>
                <li>• <strong className="text-white">Chart icon</strong> — Open the full Project Overview page</li>
                <li>• <strong className="text-white">Pencil icon</strong> — Rename the project</li>
                <li>• <strong className="text-white">Trash icon</strong> — Delete the project (owner only, cannot be undone)</li>
              </ul>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Project Overview Panel</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            The column on the right of the grid always shows an overview of one project. It opens on your most recently edited canvas; click any project card to switch to it. The panel stays in view while you scroll the grid.
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Open canvas</strong> — Enters the project.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">At a glance</strong> — Element count, open tasks and the current version.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Tasks</strong> — A progress ring by status, plus the tasks due next.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Hypercube balance</strong> — A radar of how your tagged elements spread across the faces, with the most and least developed face named.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Roadmap</strong> — Your versions as steps, with the next deadline.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Reposition</strong> — Drag the project's cover image inside the panel and save; the card uses the same framing.</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Creating a New Project</h2>
          <ol className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">1</div>
              <span>Click the <strong className="text-white">"Create New Canvas"</strong> button on the right of your cover</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">2</div>
              <span>Enter a name for your experience design project in the dialog that appears</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">3</div>
              <span>Click <strong className="text-white">"Create Map"</strong> or press Enter</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-cyan-500/20 flex items-center justify-center flex-shrink-0 text-xs text-cyan-300">4</div>
              <span>You'll be taken to the Framing wizard to begin designing your experience</span>
            </li>
          </ol>
          <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-amber-300">Free Plan:</strong> 1 canvas with up to 100 objects, every Plan view, the Quickstart templates, 3 frameworks and 25 AI credits a month.
              Upgrade to Pro for unlimited canvases and objects, the full template catalog, collaboration and the Master Plan.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Navigation Bar</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            The top navigation bar stays in view as you scroll and provides access to:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Dashboard</strong> — Return to your project list</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Documentation</strong> — Read the full documentation</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Master Plan</strong> — Every task across every canvas in one place (Pro)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Tutorials</strong> — Video walkthroughs of CXD Canvas</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Changelog icon</strong> — What is new in each release</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Bell icon</strong> — View notifications (invitations, updates, system messages)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Help menu</strong> — Contact support or report a bug</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">User menu</strong> — Profile, settings and sign out</span>
            </li>
          </ul>
          <p className="text-sm text-white/50 mt-3">On narrower windows the navigation labels collapse to icons; hover one to see its name.</p>
        </div>
      </div>
    )
  },
  {
    id: 'framing',
    title: 'Framing',
    icon: <Compass className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Framing</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Framing wizard guides you through 11 steps to establish the foundation of your experience design.
            It's organized into 6 cognitive phases: Intent, Objectives, Audience, Meaning, Structure, and Transformation.
          </p>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">When to use:</strong> Complete the wizard when creating a new project. You can return anytime by clicking "Framing" in the navbar.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Choose What You're Framing</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Before the first step, the wizard asks <strong className="text-white">"What are you framing?"</strong> The methodology adapts its
            language to your practice: same backbone, different lens. The canvas, Map, tagging and Plan work the same for all four.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-sm text-white">Experience Design</h3>
              <p className="text-xs text-white/50">Immersive, transformative experiences across realities. For experience designers, immersive artists and event creators.</p>
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-sm text-white">Ritual & Ceremony</h3>
              <p className="text-xs text-white/50">Sacred containers, retreats and rites of passage. For facilitators, retreat leaders and ceremony designers.</p>
            </div>
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-sm text-white">Learning Journey</h3>
              <p className="text-xs text-white/50">Courses, workshops and transformational education. For educators, workshop leaders and course creators.</p>
            </div>
            <div className="p-3 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-sm text-white">Brand & Product Experience</h3>
              <p className="text-xs text-white/50">How a brand is felt across every touchpoint. For brand strategists, product teams and agencies.</p>
            </div>
          </div>
          <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-amber-300">Choose carefully:</strong> You pick the framing type once for each project, and it can't be changed later.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">The 11 Steps Overview</h2>
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 1: Intent</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Step 1: Intention Core</strong> — Name your project, define the main concept, and craft your core message</p>
            </div>
            <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 2: Objectives</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Step 2: Desired Change</strong> — Define what insights, feelings, states, and knowledge participants should gain</p>
            </div>
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 3: Audience</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Step 3: Human Context</strong> — Describe audience needs, desires, and their role in the experience</p>
            </div>
            <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 4: Meaning</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Steps 4-6: World, Story, Magic</strong> — Build the narrative container: environment, journey, and transformation mechanism</p>
            </div>
            <div className="p-3 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 5: Structure</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Steps 7-9: Reality Planes, Sensory Domains, Presence Types</strong> — Configure the technical and sensory scaffolding</p>
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-white text-sm">Phase 6: Transformation</h3>
              <p className="text-xs text-white/50 mt-1"><strong>Steps 10-11: State Mapping, Trait Mapping</strong> — Connect temporary states to lasting traits</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Step-by-Step Guide</h2>

          <div className="space-y-6">
            <div className="border-l-2 border-violet-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 1: Intention Core</h3>
              <p className="text-sm text-white/60 mb-2">Define the heart of your experience:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Project Name</strong> — A memorable name for your experience</li>
                <li>• <strong className="text-white/70">Main Concept</strong> — The big idea driving the experience</li>
                <li>• <strong className="text-white/70">Core Message</strong> — The essential message participants receive (becomes your canvas center)</li>
              </ul>
            </div>

            <div className="border-l-2 border-indigo-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 2: Desired Change</h3>
              <p className="text-sm text-white/60 mb-2">Define the transformation you want to create across 4 dimensions:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Insights</strong> — What should participants understand?</li>
                <li>• <strong className="text-white/70">Feelings</strong> — What emotional responses should be evoked?</li>
                <li>• <strong className="text-white/70">States</strong> — What mental/consciousness states should be induced?</li>
                <li>• <strong className="text-white/70">Knowledge</strong> — What information and skills should be imparted?</li>
              </ul>
            </div>

            <div className="border-l-2 border-cyan-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 3: Human Context</h3>
              <p className="text-sm text-white/60 mb-2">Understand your participants:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Audience Needs</strong> — Unmet needs, pain points, aspirations</li>
                <li>• <strong className="text-white/70">Audience Desires</strong> — Motivations driving participation</li>
                <li>• <strong className="text-white/70">User Role</strong> — Are they Observer, Protagonist, or Co-Creator?</li>
              </ul>
            </div>

            <div className="border-l-2 border-purple-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Steps 4-6: World, Story, Magic</h3>
              <p className="text-sm text-white/60 mb-2">Build the meaning architecture:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">World (Step 4)</strong> — The environment/setting participants inhabit</li>
                <li>• <strong className="text-white/70">Story (Step 5)</strong> — The narrative arc and journey participants take</li>
                <li>• <strong className="text-white/70">Magic (Step 6)</strong> — The technology/practice enabling transformation</li>
              </ul>
            </div>

            <div className="border-l-2 border-pink-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 7: Reality Planes</h3>
              <p className="text-sm text-white/60 mb-2">Configure which planes of reality your experience operates within:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">PR (Physical)</strong> — Space, materials, nature, physical props</li>
                <li>• <strong className="text-white/70">VR (Virtual)</strong> — Headset-based immersive worlds</li>
                <li>• <strong className="text-white/70">AR (Augmented)</strong> — Mobile/headset overlays</li>
                <li>• <strong className="text-white/70">MR (Mixed)</strong> — Holographic projection, depth-sensing</li>
                <li>• <strong className="text-white/70">GR (Generative)</strong> — AI, procedural/algorithmic content</li>
                <li>• <strong className="text-white/70">BR (Biological)</strong> — Biometric feedback, neuro-interfaces</li>
                <li>• <strong className="text-white/70">CR (Cognitive)</strong> — Imagination, emotions, dreams</li>
              </ul>
              <p className="text-xs text-white/40 mt-2">Toggle planes on/off, drag to reorder priority, and describe interface modality for each.</p>
            </div>

            <div className="border-l-2 border-rose-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 8: Sensory Domains</h3>
              <p className="text-sm text-white/60 mb-2">Set intensity levels (0-100%) for each sensory channel:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Visual</strong> — Sight and visual perception</li>
                <li>• <strong className="text-white/70">Auditory</strong> — Sound and acoustic perception</li>
                <li>• <strong className="text-white/70">Olfactory</strong> — Smell and scent</li>
                <li>• <strong className="text-white/70">Gustatory</strong> — Taste perception</li>
                <li>• <strong className="text-white/70">Haptic</strong> — Touch and tactile feedback</li>
              </ul>
            </div>

            <div className="border-l-2 border-emerald-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Step 9: Presence Types</h3>
              <p className="text-sm text-white/60 mb-2">Set intensity levels for 6 types of presence:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Mental</strong> — Cognitive focus, lucidity, awareness</li>
                <li>• <strong className="text-white/70">Emotional</strong> — Affective engagement, empathy, awe</li>
                <li>• <strong className="text-white/70">Social</strong> — Connection with others, collective flow</li>
                <li>• <strong className="text-white/70">Embodied</strong> — Physical sensation, movement, grounding</li>
                <li>• <strong className="text-white/70">Environmental</strong> — Relationship with surroundings</li>
                <li>• <strong className="text-white/70">Active</strong> — Dynamic participation, agency, play</li>
              </ul>
            </div>

            <div className="border-l-2 border-amber-500/50 pl-4">
              <h3 className="font-semibold text-white mb-2">Steps 10-11: State & Trait Mapping</h3>
              <p className="text-sm text-white/60 mb-2">Connect temporary states to lasting traits across 4 quadrants:</p>
              <ul className="text-sm text-white/50 space-y-1">
                <li>• <strong className="text-white/70">Cognitive</strong> — Mental patterns, thought patterns, perspectives</li>
                <li>• <strong className="text-white/70">Emotional</strong> — Feeling states and emotional capacities</li>
                <li>• <strong className="text-white/70">Somatic</strong> — Body states, sensations, embodied habits</li>
                <li>• <strong className="text-white/70">Relational</strong> — Connection with self, others, world</li>
              </ul>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Navigation Tips</h2>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Progress bar</strong> at the top shows your completion percentage</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Step navigation</strong> at the bottom lets you jump to any step by clicking its icon</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span>On the final step, click <strong className="text-white">"Complete"</strong> to finish</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">When You Finish</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Your answers become a living canvas. Under <strong className="text-white">"How should your canvas start?"</strong> choose one of three options:
          </p>
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-sm text-white">Framing blocks (Recommended)</h3>
              <p className="text-xs text-white/50">Your framing as a connected board of live cards, personas and prompts.</p>
            </div>
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-sm text-white">AI Composer (Pro)</h3>
              <p className="text-xs text-white/50">AI reads your framing and sets up the best-fitting template.</p>
            </div>
            <div className="p-3 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-sm text-white">Blank</h3>
              <p className="text-xs text-white/50">Start empty and drag blocks in whenever you want them.</p>
            </div>
          </div>
          <p className="text-sm text-white/50 mt-3">Then go straight to the Canvas, the Hypercube Map or the Plan.</p>
        </div>
      </div>
    )
  },
  {
    id: 'canvas',
    title: 'Canvas',
    icon: <Layout className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Canvas</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Canvas is your infinite spatial workspace where you design, visualize, and connect
            all elements of your experience. It supports freeform cards, shapes, images, boards, containers, and more.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Navigation Controls</h2>
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-violet-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-sm text-violet-300">Pan</span>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Pan the Canvas</h3>
                <p className="text-xs text-white/50">Click and drag on empty canvas space to pan around. Works with mouse or touch.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-sm text-cyan-300">Zoom</span>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Zoom In/Out</h3>
                <p className="text-xs text-white/50">Scroll wheel to zoom (zooms toward cursor). Use +/- buttons in the left toolbar, or pinch on touch devices.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-sm text-purple-300">Fit</span>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-white">Fit All / Reset View</h3>
                <p className="text-xs text-white/50">"Fit All" zooms to show all elements. "Reset View" returns to the origin point.</p>
              </div>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Element Types (Toolbar)</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            The center toolbar holds 9 element tools plus Comment mode. Click a tool, then click on the canvas to place it.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-sm text-white">Freeform Card (C)</h3>
              <p className="text-xs text-white/50">Post-it style cards for notes. Can be marked as tasks with subtasks.</p>
            </div>
            <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <h3 className="font-semibold text-sm text-white">Text (T)</h3>
              <p className="text-xs text-white/50">Rich text elements with gradient text support and font selection.</p>
            </div>
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-sm text-white">Shape (F)</h3>
              <p className="text-xs text-white/50">6 shapes: Rectangle, Circle, Diamond, Triangle, Hexagon, Star. Customizable colors.</p>
            </div>
            <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-sm text-white">Image (I)</h3>
              <p className="text-xs text-white/50">Upload images or drag & drop. Supports crop, flip, and rotation. Generate one from a prompt, edit it with a prompt, or remove its background from the toolbar. Switch to Storyboard for a framed cell with a caption, or convert an image with "Add caption (storyboard)".</p>
            </div>
            <div className="p-3 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-sm text-white">Container (O)</h3>
              <p className="text-xs text-white/50">Group elements together. Children move with parent. Auto-expands to fit content. Drag to draw one around existing elements and it captures any whose center is inside. Containers can nest.</p>
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-sm text-white">Line (L)</h3>
              <p className="text-xs text-white/50">Connect elements with lines. Drag handles to adjust start/end points and bends. New connectors pick up the color of the flow they extend, and connecting two elements copies the source's Hypercube tags to the target.</p>
            </div>
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <h3 className="font-semibold text-sm text-white">Link (E)</h3>
              <p className="text-xs text-white/50">3 modes: Link (rich URL preview), Embed (live content on the canvas), or File (upload).</p>
            </div>
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
              <h3 className="font-semibold text-sm text-white">Board (B)</h3>
              <p className="text-xs text-white/50">A full canvas inside your canvas. Double-click the hexagon portal to step inside. Navigate via breadcrumb path.</p>
            </div>
            <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/20">
              <h3 className="font-semibold text-sm text-white">Table</h3>
              <p className="text-xs text-white/50">Data grids with resizable, reorderable rows and columns. Solid or gradient fills per cell, row, column or table. Rows grow to fit your text.</p>
            </div>
            <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20">
              <h3 className="font-semibold text-sm text-white">Comment mode</h3>
              <p className="text-xs text-white/50">Click the canvas, write your comment, then press Enter or Post. Threads stay pinned in place, so teammates can reply next to the thing being discussed, then resolve it.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Keyboard Shortcuts</h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-white text-sm mb-2">Element Creation</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">T</kbd> Text</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">C</kbd> Card</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">B</kbd> Board</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">L</kbd> Line</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">I</kbd> Image</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">O</kbd> Container</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">E</kbd> Link</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">F</kbd> Shape</div>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-white text-sm mb-2">Edit Operations</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+Z</kbd> Undo</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+Shift+Z</kbd> Redo</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+C</kbd> Copy</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+V</kbd> Paste</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+D</kbd> Duplicate</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Delete</kbd> Delete</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+G</kbd> Group</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+Shift+G</kbd> Ungroup</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+Shift+E</kbd> Export</div>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-white text-sm mb-2">Navigation</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Arrow keys</kbd> Move 1px</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Shift+Arrows</kbd> Move 10px</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Esc</kbd> Deselect</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Space+Drag</kbd> Pan</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+.</kbd> Focus mode</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Ctrl+L</kbd> Connect selected</div>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-white text-sm mb-2">Special Actions</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Alt+Drag</kbd> Duplicate while dragging</div>
                <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Shift+Drag</kbd> Marquee select multiple</div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Selection & Editing</h2>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Single click</strong> selects an element (shows cyan selection ring)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Shift+Click</strong> adds/removes from multi-selection</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Double-click</strong> to edit content (text, cards, links)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Drag</strong> to move selected elements</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Right-click</strong> or <strong className="text-white">Shift+drag on background</strong> for marquee selection</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Task Cards</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Freeform cards can be converted to tasks that appear in Plan view:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Markdown checkboxes</strong> — Type <code className="bg-white/10 px-1 rounded">- [ ]</code> to create subtasks</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Mark as Task button</strong> — Click the checkmark in the card toolbar</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Hypercube tags</strong> — Tag cards with any of the 6 dimensions</span>
            </li>
          </ul>
          <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-purple-300">Visual indicator:</strong> Task cards show a small purple dot in the top-right corner.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Canvas Inbox</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Inbox is a holding area for things that don't have a place on the canvas yet. It has <strong className="text-white">Tasks</strong> and <strong className="text-white">Notes</strong> tabs, and tasks can be filtered by status.
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Add to it</strong> — Use "New note", choose "Send to Inbox" on an element, drag an element onto the Inbox button, or save an AI reply</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Place an item</strong> — Drag it out of the Inbox and drop it anywhere on the canvas</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Hypercube Tagging</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Tag canvas elements with the 6 Hypercube dimensions to organize them by experiential domain:
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
            <div className="p-2 rounded bg-violet-500/10 border border-violet-500/20 text-white/70">Reality Planes</div>
            <div className="p-2 rounded bg-pink-500/10 border border-pink-500/20 text-white/70">Sensory Domains</div>
            <div className="p-2 rounded bg-cyan-500/10 border border-cyan-500/20 text-white/70">Presence Types</div>
            <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20 text-white/70">State Mapping</div>
            <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-white/70">Trait Mapping</div>
            <div className="p-2 rounded bg-indigo-500/10 border border-indigo-500/20 text-white/70">Meaning Architecture</div>
          </div>
          <p className="text-sm text-white/50 mt-3">Tagged elements appear in the Hypercube Map view for visualization and analysis.</p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Cyberdelic Assistant <span className="text-xs bg-violet-500/30 px-2 py-0.5 rounded ml-2 align-middle">Beta</span></h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Open the Cyberdelic Assistant from its launcher in Canvas or Plan and describe what you need. It works on the board you have open
            and always shows a preview before anything changes.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <h3 className="font-semibold text-white mb-2">It can</h3>
              <ul className="text-sm text-white/60 space-y-2">
                <li>• Draw flows, loops, mind maps, spines, tables and quadrants, and revise them in place</li>
                <li>• Edit what is on the board: rename, restyle, tag, group, connect, delete</li>
                <li>• Add tasks to your Plan and notes to your Inbox</li>
                <li>• Review your canvas and pin comments where something needs work</li>
              </ul>
            </div>
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-white mb-2">Not yet</h3>
              <ul className="text-sm text-white/60 space-y-2">
                <li>• See inside images or files, or edit images</li>
                <li>• Work on boards other than the one you have open</li>
                <li>• Route a connector around other elements (connectors are straight)</li>
              </ul>
            </div>
          </div>
          <ul className="space-y-2 text-white/60 mt-4">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Quick starts</strong> — A new chat opens on one-click actions such as Draw from my project, Review my canvas, Tag my elements and Notes into tasks. Each shows its credit cost.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Tag elements</strong> — Type @ and a name to point at a card, task, container or board, as in “make @Welcome ritual shorter”. Shift+Enter starts a new line.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Pick a form</strong> — When your request leaves the diagram type open, the assistant proposes forms with a recommendation in front; one click carries on.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Rework a selection</strong> — Select elements and ask for a redraw; their content and tags are kept. Tidy, connect and redraw tools for two or more selected elements use no credits.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Rate the result</strong> — The thumbs on each result are what improve the assistant during the beta.</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Left Toolbar (Navigation)</h2>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Zoom In/Out</strong> — Adjust zoom level</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Zoom percentage</strong> — Shows current zoom level</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Reset View</strong> — Return to origin (0,0)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Fit All</strong> — Zoom to show all elements</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Undo/Redo</strong> — Reverse or replay actions</span>
            </li>
          </ul>
        </div>
      </div>
    )
  },
  {
    id: 'templates',
    title: 'Templates',
    icon: <Sparkles className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Templates & Frameworks</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            Start from a real design. Templates aren't empty boxes: they come with tinted zones, guidance, connected flows,
            and cards already styled for you to edit. Frameworks add a library of proven methods you can run on the canvas.
          </p>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">Where to find them:</strong> Click <strong>Templates</strong> in the navbar or your account menu to open <strong>Add a Template</strong>.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Quickstart Templates</h2>
          <p className="text-white/60 mb-4 leading-relaxed">Four templates available on every plan:</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-sm text-white">Intention Core Starter</h3>
              <p className="text-xs text-white/50">Anchor the experience: pulls, anti-vision and the evidence behind both.</p>
            </div>
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <h3 className="font-semibold text-sm text-white">World · Story · Magic</h3>
              <p className="text-xs text-white/50">Portal walls for your meaning architecture.</p>
            </div>
            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-sm text-white">User Persona Engine</h3>
              <p className="text-xs text-white/50">Gather real signals in four zones, then distill them into persona boards.</p>
            </div>
            <div className="p-3 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-sm text-white">Storyboard Flow</h3>
              <p className="text-xs text-white/50">One opening shot branches into two sequences and reconverges.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Templates Inside Templates</h2>
          <p className="text-white/60 leading-relaxed">
            In Quickstart templates, the hexagon portals open onto layouts of their own. Double-click one to land in a ready-to-fill
            Storyboard, Moodboard or Research board instead of a blank canvas.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">What's in Each Plan</h2>
          <div className="space-y-3">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Free</h3>
              <p className="text-sm text-white/60">The 4 Quickstart templates, plus 3 frameworks: Iceberg Model, How Might We + Crazy 8s, and Impact–Effort Matrix.</p>
            </div>
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-2">Pro and Lifetime</h3>
              <p className="text-sm text-white/60">The full catalog across Experience Design, Product & Brand, Creative & General and all 12 frameworks, plus AI Composer at the end of the Framing wizard.</p>
            </div>
          </div>
        </div>
      </div>
    )
  },
  {
    id: 'map',
    title: 'Map',
    icon: <Layers className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Hypercube Map</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            The Hypercube Map is a 3D visualization that shows your experience design across 6 dimensions simultaneously.
            It helps you understand balance, identify gaps, and see relationships between different aspects of your design.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Why a Hypercube</h2>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20 mb-4">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">Flat tools produce flat experiences.</strong> The Hypercube gives experience design dimensional intelligence.
            </p>
          </div>
          <div className="text-white/60 leading-relaxed space-y-4">
            <p>
              Experiences are layered. They happen on more than one surface of reality at once, activate more than one sense,
              and shift more than one kind of presence.
            </p>
            <p>
              That's why CXD uses a higher-dimensional geometry: six faces, six dimensions, and one object you can rotate, tag,
              and align every part of your experience to.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">The 6 Dimensions (Faces)</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Each face of the hypercube represents a different dimension of experience design. They're color-coded for easy identification:
          </p>
          <div className="space-y-3">
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-1">Reality Planes <span className="text-violet-400">(Purple)</span></h3>
              <p className="text-sm text-white/60">The technical substrate — which realities does your experience operate in? PR, VR, AR, MR, GR, BR, CR.</p>
            </div>
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-white mb-1">Sensory Domains <span className="text-amber-400">(Amber)</span></h3>
              <p className="text-sm text-white/60">Embodied input — how are the senses engaged? Visual, Auditory, Olfactory, Gustatory, Haptic.</p>
            </div>
            <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-white mb-1">Presence Types <span className="text-cyan-400">(Cyan)</span></h3>
              <p className="text-sm text-white/60">Quality of being — what kinds of presence does the experience cultivate? Mental, Emotional, Social, Embodied, Environmental, Active.</p>
            </div>
            <div className="p-4 rounded-lg bg-teal-500/10 border border-teal-500/20">
              <h3 className="font-semibold text-white mb-1">State Mapping <span className="text-teal-400">(Teal)</span></h3>
              <p className="text-sm text-white/60">Momentary conditions — what temporary states will participants experience? Cognitive, Emotional, Somatic, Relational.</p>
            </div>
            <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-white mb-1">Trait Mapping <span className="text-purple-400">(Violet)</span></h3>
              <p className="text-sm text-white/60">Lasting structure — what enduring traits should be cultivated? The transformation that persists after the experience ends.</p>
            </div>
            <div className="p-4 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-white mb-1">Meaning Architecture <span className="text-pink-400">(Magenta)</span></h3>
              <p className="text-sm text-white/60">Story and context — World (environment), Story (narrative arc), Magic (transformation mechanism).</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Moving Around</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-2">The Cube</h3>
              <ul className="text-sm text-white/60 space-y-2">
                <li>• <strong className="text-white">Drag</strong> to turn it and <strong className="text-white">scroll</strong> to zoom, right away</li>
                <li>• <strong className="text-white">Click a face</strong> to open it, on the cube or in the list on the left. Pointing at a name in the list turns the cube to that face</li>
                <li>• <strong className="text-white">Click an edge</strong> to see how its two faces shape each other</li>
                <li>• With a face open, the <strong className="text-white">names around it</strong> lead to its neighbours</li>
              </ul>
            </div>
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-white mb-2">Around It</h3>
              <ul className="text-sm text-white/60 space-y-2">
                <li>• <strong className="text-white">Stages</strong> run along the top, with how much of each is designed. With a face open, the bars show that face only</li>
                <li>• <strong className="text-white">Suggestions</strong> under the cube are good places to start. A request opens in the assistant for you to edit before sending</li>
                <li>• <strong className="text-white">Ask</strong> the assistant from the box under the cube. The conversation opens beside it</li>
              </ul>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Visual Indicators</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            The hypercube communicates information through visual cues:
          </p>
          <ul className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <div>
                <strong className="text-white">Face Color (Tint)</strong>
                <p className="text-sm">Each face has a unique color that never changes — purple for Reality Planes, amber for Sensory, etc.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <div>
                <strong className="text-white">Glow Intensity</strong>
                <p className="text-sm">Brighter glow = more developed dimension. Dim = undeveloped. Bright = well-populated.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <div>
                <strong className="text-white">Glow Pattern</strong>
                <ul className="text-sm mt-1 ml-4 space-y-1">
                  <li>• <strong className="text-white/80">Stable</strong> — Coherent, well-developed (steady glow)</li>
                  <li>• <strong className="text-white/80">Pulsing</strong> — Active but incomplete (slow pulse)</li>
                  <li>• <strong className="text-white/80">Fractured</strong> — Overloaded or conflicting (turbulent effect)</li>
                </ul>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <div>
                <strong className="text-white">Percentage and Ring</strong>
                <p className="text-sm">How developed each face is, from your Framing answers and tagged elements.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <div>
                <strong className="text-white">Dashed Outline</strong>
                <p className="text-sm">A change the assistant proposes. The faces it touches are outlined, with the numbers before and after, until you apply or discard it.</p>
              </div>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Working with Tagged Elements</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Select a face, then open the tagged list under the cube to see its canvas elements:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Quick View</strong> — Click the eye icon to preview element content in a modal</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">View on Canvas</strong> — Click the pin icon to navigate to the element on the canvas</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Open Link</strong> — For link elements, click to open the URL in a new tab</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Ask the Assistant in the Map</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Tag canvas elements to a face to give them context, then ask questions and get answers grounded in exactly what you tagged.
          </p>
          <ol className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">1</div>
              <span>On the canvas, select an element and use <strong className="text-white">Tag to Hypercube</strong>. In the Map, <strong className="text-white">Suggest tags</strong> proposes tags for you to review first</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">2</div>
              <span>Open the <strong className="text-white">Cyberdelic Assistant</strong> to ask about your whole design, or select a face or the Core to scope the chat to it</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">3</div>
              <span>Use the actions under a reply, when it has something to act on: <strong className="text-white">Save as note</strong> puts it in your Canvas Inbox, and <strong className="text-white">Add tasks</strong> lets you review tasks before adding them to your Plan</span>
            </li>
          </ol>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Find Connections</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            A tag or a connector links an element to the core, but it doesn't say why. Open a face, choose Find connections, and answer one question at a time.
            You see the whole element, your core, and what your answer adds to it. The assistant only asks: the reasons are yours.
          </p>
          <ul className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Ask me more</strong> — The assistant reads your answer and asks what follows from it (1 credit, or your own Claude key). The first questions are free</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">That's why</strong> — When you have found it, edit your words and keep them. The dashed line to the core turns solid, and the element shows your reason</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">What it adds</strong> — A ring counts the elements that hold your core up, one arc per face. Open the Core and read them all together from the reasons button under the cube</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Between two faces</strong> — Click an edge of the cube to see what the two faces share and think about how they meet. What you keep becomes a card on both, in your Canvas Inbox</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">When the core changes</strong> — The Map asks whether your earlier reasons still hold</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Microphone</strong> — Speak instead of typing, here and in the assistant. Your browser turns speech into text, and some browsers, such as Chrome, send the audio to their own service to do it</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">System Insights</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Select a face, the Core or a chat to open the System Insights panel. It reviews your design for Balance, Coverage, Coherence, Risk,
            Opportunity and Integration. Fix an insight with the assistant, add it to Plan as a task, or dismiss it. Its questions are folded underneath.
          </p>
          <p className="text-sm text-white/50">When a chat is scoped to a face or the Core, the <strong className="text-white/70">Configure</strong> button in its header opens that face&apos;s settings, with the cube still in view.</p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">AI Credits and Your Own Key</h2>
          <p className="text-white/60 leading-relaxed">
            The assistant runs on Claude. A message uses 1 credit and a canvas change uses 8; the credit menu in the navbar shows what you have left.
            On Pro and Lifetime you can add your own Claude key under <strong className="text-white">Settings → AI</strong>. The assistant then runs on your Anthropic account and uses no credits.
          </p>
          <p className="mt-3 text-white/60 leading-relaxed">
            Generated images use 5 to 8 credits each, depending on the model; the prompt panel shows the total before you start. Removing a background counts as one image. Your own Google or OpenAI key works for these in the same way.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Keyboard Shortcuts</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">1-6</kbd> Select face</div>
            <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">0</kbd> Select core</div>
            <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Arrows</kbd> Navigate faces</div>
            <div className="p-2 rounded bg-white/5"><kbd className="bg-white/10 px-1.5 py-0.5 rounded">Esc</kbd> Exit mode</div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">The Core (Center)</h2>
          <p className="text-white/60 leading-relaxed">
            The inner cube represents your experience's <strong className="text-white">Intention Core</strong> — the foundational vision
            established in the Framing wizard. Click the "Core" button or press <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-xs">0</kbd> to
            select it. When selected, it glows electric purple.
          </p>
        </div>
      </div>
    )
  },
  {
    id: 'plan',
    title: 'Plan',
    icon: <ClipboardList className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Plan View</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            Plan View transforms your canvas cards into actionable tasks. It provides 5 views
            to manage your experience production: Roadmap, Kanban, Table, Timeline, and Calendar. Same tasks,
            different perspectives, and every view writes back to the element it came from on the canvas.
          </p>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">All plans:</strong> Plan View is included on every plan, including Free. The cross-project Master Plan is a Pro feature.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">How Cards Become Tasks</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Canvas cards automatically appear in Plan View when they meet ANY of these conditions:
          </p>
          <div className="space-y-3">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">1. Markdown Checkboxes</h3>
              <p className="text-sm text-white/60 mb-2">Add checkbox syntax in your card content:</p>
              <div className="bg-black/30 p-3 rounded font-mono text-sm text-white/70">
                - [ ] Design wireframes<br />
                - [ ] Build prototype<br />
                - [x] Define requirements
              </div>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">2. Mark as Task Button</h3>
              <p className="text-sm text-white/60">Select a card on the canvas and click the checkmark icon in the toolbar. A purple dot appears on the card corner.</p>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">3. Hypercube Tags</h3>
              <p className="text-sm text-white/60">Cards tagged with any of the 6 hypercube dimensions will appear in Plan View.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">The 5 Views</h2>
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-pink-500/10 border border-pink-500/20">
              <h3 className="font-semibold text-white mb-2">Roadmap View</h3>
              <p className="text-sm text-white/60">Your versions as milestones. Open a version to set its OKRs (Objectives & Key Results).</p>
            </div>
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-2">Kanban View</h3>
              <p className="text-sm text-white/60 mb-2">Drag-and-drop task cards across 4 status columns:</p>
              <div className="flex gap-2 text-xs">
                <span className="px-2 py-1 rounded bg-gray-500/20 text-white/70">To Do</span>
                <span className="px-2 py-1 rounded bg-blue-500/20 text-white/70">In Progress</span>
                <span className="px-2 py-1 rounded bg-red-500/20 text-white/70">Blocked</span>
                <span className="px-2 py-1 rounded bg-green-500/20 text-white/70">Done</span>
              </div>
            </div>
            <div className="p-4 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <h3 className="font-semibold text-white mb-2">Table View</h3>
              <p className="text-sm text-white/60">Sortable spreadsheet-style view with columns for Status, Title, Hypercube Faces, Priority, Due Date, and Progress. Click column headers to sort.</p>
            </div>
            <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-white mb-2">Timeline View (Gantt)</h3>
              <p className="text-sm text-white/60">Gantt-style visualization. Tasks with start/due dates appear as horizontal bars. Drag bars to reschedule. Zoom: Day, Week, or Month. Drag between tasks to create a dependency. With Auto-reschedule dependencies on, moving a task later pushes the tasks waiting on it forward; moving it earlier leaves them where they are.</p>
            </div>
            <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-white mb-2">Calendar View</h3>
              <p className="text-sm text-white/60">Month, Week, or Day calendar. Tasks appear on their due dates. Double-click a date to zoom in. Drag tasks to reschedule.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Task Properties</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Select any task to open the detail panel on the right. You can edit:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Status</h4>
              <p className="text-xs text-white/50">To Do, In Progress, Blocked, Done</p>
            </div>
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Priority</h4>
              <p className="text-xs text-white/50">Low, Medium, High, Urgent</p>
            </div>
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Due Date</h4>
              <p className="text-xs text-white/50">When the task should be completed</p>
            </div>
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Start Date</h4>
              <p className="text-xs text-white/50">When work should begin</p>
            </div>
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Assignee</h4>
              <p className="text-xs text-white/50">Who is responsible</p>
            </div>
            <div className="p-3 rounded bg-white/5">
              <h4 className="font-semibold text-white text-sm">Estimated Hours</h4>
              <p className="text-xs text-white/50">Time effort estimate</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Filtering Tasks</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            In Timeline view, open the <strong className="text-white">Filter</strong> menu to narrow tasks by:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Status</strong> — Filter by one or more status values</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Priority</strong> — Filter by priority level</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Hypercube Faces</strong> — Filter by dimension tags, to see only the slice you're designing</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Subtasks & Progress</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Cards with markdown checkboxes have automatic subtask tracking:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span>Each <code className="bg-white/10 px-1 rounded">- [ ]</code> line becomes a subtask</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span>Toggle subtasks complete in the detail panel</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span>Progress bar shows completion percentage</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span>Task auto-completes when all subtasks are checked</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Navigation</h2>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">View in Canvas</strong> — Click the arrow button on any task to jump to its location on the canvas. The element will be centered and briefly highlighted.</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Add Task</strong> — Click the + button in the header to create a new task card directly from Plan View.</span>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Sync to Your Calendar <span className="text-xs bg-violet-500/30 px-2 py-0.5 rounded ml-2 align-middle">Pro</span></h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Deadlines land in the calendar you already live in. Open <strong className="text-white">Sync to Calendar</strong> from your profile, or
            <strong className="text-white"> Calendar Feed</strong> in Export & Deliverables, copy your feed link, and subscribe to it:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Google Calendar</strong> — Settings → Add calendar → From URL</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Apple Calendar</strong> — File → New Calendar Subscription</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Outlook</strong> — Add calendar → Subscribe from web</span>
            </li>
          </ul>
        </div>
      </div>
    )
  },
  {
    id: 'collaborate',
    title: 'Collaborate',
    icon: <Users className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Collaboration</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            CXD Canvas supports real-time collaboration so you can design experiences together with your team.
            See live cursors, share feedback, and co-create seamlessly.
          </p>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">Pro Feature:</strong> Collaboration requires a Pro subscription. You can invite up to 5 collaborators per project.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Inviting Collaborators</h2>
          <ol className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">1</div>
              <span>Click the <strong className="text-white">User+ icon</strong> on your project card in the Dashboard</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">2</div>
              <span>The Collaboration Panel opens — enter your collaborator's email address</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">3</div>
              <span>Click <strong className="text-white">Invite</strong> — they'll receive an email invitation</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">4</div>
              <span>They click "Accept Invitation" in the email (expires in 7 days)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">5</div>
              <span>Once accepted, they appear as a collaborator and can edit the canvas</span>
            </li>
          </ol>
          <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-cyan-300">Note:</strong> If the invited person already has a CXD account, they'll also receive an in-app notification.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Real-Time Features</h2>
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Live Cursors</h3>
              <p className="text-sm text-white/60">See where each collaborator's cursor is positioned on the canvas in real-time. Each person has a unique color and their name appears next to their cursor.</p>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Presence Indicators</h3>
              <p className="text-sm text-white/60">Collaborator avatars appear in the header. A green dot indicates they're currently online. Click the avatars to open the collaboration panel.</p>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Instant Sync</h3>
              <p className="text-sm text-white/60">All changes sync instantly: element creation, editing, moving, deleting, and even Framing wizard updates. Everyone sees the same canvas state.</p>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Selection Tracking</h3>
              <p className="text-sm text-white/60">See which elements other collaborators have selected. This helps avoid editing conflicts.</p>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10">
              <h3 className="font-semibold text-white mb-2">Follow a Collaborator</h3>
              <p className="text-sm text-white/60">Ride along with someone. Click their bubble under the Collaboration button in the navbar and your view centers on their cursor, matches their zoom and moves between boards with them. Click anywhere to stop following.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Permission Levels</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left py-2 px-3 text-white/70">Action</th>
                  <th className="text-center py-2 px-3 text-amber-400">Owner</th>
                  <th className="text-center py-2 px-3 text-cyan-400">Collaborator</th>
                </tr>
              </thead>
              <tbody className="text-white/60">
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">View canvas</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Edit content</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Add/remove elements</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Export canvas</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Invite collaborators</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">—</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Remove collaborators</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">—</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Change settings</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">—</td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Delete project</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Managing Collaborators</h2>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">View team</strong> — Open the collaboration panel to see all team members and their online status</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Revoke invitation</strong> — Cancel pending invitations before they're accepted</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Remove collaborator</strong> — Remove someone's access (owner only)</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Leave project</strong> — Collaborators can remove themselves from a project</span>
            </li>
          </ul>
        </div>
      </div>
    )
  },
  {
    id: 'sharing',
    title: 'Sharing & Export',
    icon: <Share2 className="w-4 h-4" />,
    content: (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold mb-4 text-gradient-purple">Sharing & Export</h1>
          <p className="text-white/60 mb-4 leading-relaxed">
            Share your experience design with stakeholders, clients, and team members.
            Export boards, briefs and production documents straight from your live project.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Share Links (Read-Only)</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Generate a public link that anyone can use to view your project without logging in:
          </p>
          <ol className="space-y-3 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">1</div>
              <span>Open your project and click <strong className="text-white">Share</strong> in the canvas navbar</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">2</div>
              <span>A unique share link is generated and automatically <strong className="text-white">copied to your clipboard</strong></span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-violet-500/20 flex items-center justify-center flex-shrink-0 text-xs text-violet-300">3</div>
              <span>Send the link to anyone — <strong className="text-white">no login required</strong> to view</span>
            </li>
          </ol>
          <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-cyan-300">Share page features:</strong> Viewers see two modes — a collapsible <strong>Summary</strong> showing
              all CXD data (intention, audience, reality planes, etc.) and a read-only <strong>Canvas</strong> view to explore your design.
            </p>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Sharing vs. Collaboration</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="text-left py-2 px-3 text-white/70">Feature</th>
                  <th className="text-center py-2 px-3 text-violet-400">Share Link</th>
                  <th className="text-center py-2 px-3 text-cyan-400">Collaboration</th>
                </tr>
              </thead>
              <tbody className="text-white/60">
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Login required</td>
                  <td className="text-center py-2 px-3">No</td>
                  <td className="text-center py-2 px-3">Yes</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Can view</td>
                  <td className="text-center py-2 px-3">✓</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Can edit</td>
                  <td className="text-center py-2 px-3">—</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Real-time sync</td>
                  <td className="text-center py-2 px-3">—</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr className="border-b border-white/5">
                  <td className="py-2 px-3">Live cursors</td>
                  <td className="text-center py-2 px-3">—</td>
                  <td className="text-center py-2 px-3">✓</td>
                </tr>
                <tr>
                  <td className="py-2 px-3">Pro required</td>
                  <td className="text-center py-2 px-3">No</td>
                  <td className="text-center py-2 px-3">Yes</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Export & Deliverables</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            Open the <strong className="text-white">Export & Deliverables</strong> hub from the canvas navbar. Everything is generated from your live project:
          </p>
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <h3 className="font-semibold text-white mb-2">Board Image or PDF</h3>
              <p className="text-sm text-white/60">Your whole board, or just a selection, as one PNG, JPEG or vector PDF with sharp, selectable text. You can also copy it as a PNG, ready to paste into an AI chat. Shortcut: <kbd className="bg-white/10 px-1.5 py-0.5 rounded text-xs">Ctrl/Cmd+Shift+E</kbd>.</p>
            </div>
            <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20">
              <h3 className="font-semibold text-white mb-2">Pitch One-Pager</h3>
              <p className="text-sm text-white/60">An AI-built pitch tuned to what you want to emphasize: theme, sections, project images and length. Preview it, download it, or save it as a PDF.</p>
            </div>
            <div className="p-4 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <h3 className="font-semibold text-white mb-2">Experience Requirement Document</h3>
              <p className="text-sm text-white/60">The full spec across all six dimensions, for whoever builds the experience.</p>
            </div>
            <div className="p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/20">
              <h3 className="font-semibold text-white mb-2">Production Pack and Role-Scoped Briefs</h3>
              <p className="text-sm text-white/60">Every task as a spreadsheet with a versions and milestones summary, plus per-discipline briefs filtered by hypercube face so each collaborator gets only what they own.</p>
            </div>
            <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20">
              <h3 className="font-semibold text-white mb-2">Experience Flow Timeline and Facilitation Sheet</h3>
              <p className="text-sm text-white/60">A visual timeline of the flow stages with timing, engagement and notes, and a state-care sheet with consent and integration notes for the facilitator.</p>
            </div>
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <h3 className="font-semibold text-white mb-2">Share Link and Calendar Feed</h3>
              <p className="text-sm text-white/60">A read-only live view of the canvas, and an ICS feed of task due dates and milestones for your calendar.</p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-semibold mb-3 text-white">Notifications</h2>
          <p className="text-white/60 mb-4 leading-relaxed">
            CXD Canvas sends notifications for important events. Click the bell icon in the navbar to view them:
          </p>
          <ul className="space-y-2 text-white/60">
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Collaboration invitations</strong> — When someone invites you to their project</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Share link generated</strong> — Confirmation when you create a share link</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">Export complete</strong> — When your export is ready for download</span>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-2 flex-shrink-0" />
              <span><strong className="text-white">System announcements</strong> — New features and updates</span>
            </li>
          </ul>
          <div className="p-4 rounded-lg bg-violet-500/10 border border-violet-500/20 mt-4">
            <p className="text-sm text-white/70">
              <strong className="text-violet-300">Tip:</strong> Notifications can be marked as read individually or all at once.
              They automatically expire after their relevance period (24 hours for saves, 30 days for share links, etc.).
            </p>
          </div>
        </div>
      </div>
    )
  },
];

export default function DocsPage() {
  const [selectedSection, setSelectedSection] = useState(docSections[0]);

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Interactive Shimmer Grid Background */}
      <ShimmerGrid
        dotSize={1.5}
        dotSpacing={24}
        baseColor="rgba(110, 56, 236, 0.1)"
        hoverColor="rgba(138, 99, 255, 0.5)"
        hoverSize={400}
        smoothing={60}
      />

      {/* Background gradient overlay */}
      <div className="fixed inset-0 hero-gradient pointer-events-none" />

      {/* Decorative orbs */}
      <div className="glow-orb" style={{ top: '10%', right: '10%', opacity: 0.3 }} />
      <div className="glow-orb glow-orb-cyan" style={{ bottom: '20%', left: '5%', opacity: 0.2 }} />

      <DashboardNavbar />

      <div className="relative z-10 container mx-auto px-4 pl-24 2xl:pl-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl md:text-5xl font-bold mb-3">
            <span className="text-gradient-purple">Documentation</span>
          </h1>
          <p className="text-white/50 text-lg max-w-2xl">
            Learn how to use CXD Canvas to design transformational experiences
          </p>
        </div>

        <div className="grid grid-cols-12 gap-6 items-start">
          {/* Sidebar */}
          <div className="col-span-12 md:col-span-3">
            <div className="glass-card rounded-xl ">
              <ScrollArea className="h-[calc(100vh-180px)]">
                <div className="p-4 space-y-1">
                  {docSections.map((section) => (
                    <button
                      key={section.id}
                      onClick={() => setSelectedSection(section)}
                      className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all text-left ${selectedSection.id === section.id
                        ? 'bg-violet-500/20 text-white border border-violet-500/30'
                        : 'hover:bg-white/5 text-white/60 hover:text-white border border-transparent'
                        }`}
                    >
                      <span className={selectedSection.id === section.id ? 'text-violet-400' : 'text-white/40'}>
                        {section.icon}
                      </span>
                      <span className="text-sm font-medium">{section.title}</span>
                      {selectedSection.id === section.id && (
                        <ChevronRight className="w-4 h-4 ml-auto text-violet-400" />
                      )}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </div>

          {/* Content */}
          <div className="col-span-12 md:col-span-9">
            <div className="glass-card rounded-xl">
              <ScrollArea className="h-[calc(100vh-180px)]">
                <div className="p-8">
                  {selectedSection.content}
                </div>
              </ScrollArea>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
