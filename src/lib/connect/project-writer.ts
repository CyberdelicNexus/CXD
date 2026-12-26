/**
 * Changes a project's saved document from the server, safely alongside open tabs.
 *
 * Follows the same rules as a browser tab: rebuild the Y.Doc, reconcile it with
 * project_data, change it, then write both columns together and tell open tabs.
 * The write only goes through if nobody saved since the read. Otherwise it starts
 * again from the newer version, so a person's work is never overwritten.
 */
import * as Y from 'yjs';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CXDProject } from '@/types/cxd-schema';
import { base64ToUint8Array, uint8ArrayToBase64 } from '@/lib/yjs/encoding-utils';
import { YJS_FINGERPRINT_FIELD, fingerprintYjsState } from '@/lib/yjs/state-fingerprint';
import { mergeProjectWithDoc } from '@/lib/yjs/supabase-persistence';
import {
  createProjectYDoc, getYDocElements, initializeYDoc, reconcileCanvasIntoYDoc, seedProjectExtrasIntoYDoc, yDocToProject,
} from '@/lib/yjs/y-doc-factory';

const ORIGIN = 'connect';
const ATTEMPTS = 6;

export class ProjectBusyError extends Error {}

export async function changeProject<T>(supabase: SupabaseClient, projectId: string, change: (doc: Y.Doc) => T): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 100 * attempt + Math.random() * 150));
    const { data: row, error } = await supabase.from('cxd_projects')
      .select('yjs_state, project_data, updated_at').eq('id', projectId).maybeSingle();
    if (error || !row) throw new Error(`project load failed: ${error?.message ?? 'not found'}`);

    const project = { ...(row.project_data as object | null), id: projectId } as CXDProject;
    const doc = createProjectYDoc();
    try {
      let saved: Uint8Array | null = null;
      if (row.yjs_state) {
        saved = base64ToUint8Array(row.yjs_state as string);
        Y.applyUpdate(doc, saved, 'persistence');
      }
      const before = Y.encodeStateVector(doc);
      if (saved) {
        // Same decision as a tab makes on load (yjs-project-context.tsx).
        const stamp = (project as unknown as Record<string, unknown>)[YJS_FINGERPRINT_FIELD];
        const descends = stamp === undefined || stamp === fingerprintYjsState(row.yjs_state as string);
        seedProjectExtrasIntoYDoc(doc, project);
        reconcileCanvasIntoYDoc(doc, project, descends ? saved : null);
      } else {
        initializeYDoc(doc, project);
      }

      let changed = false;
      const notice = (_: Uint8Array, origin: unknown) => { if (origin === ORIGIN) changed = true; };
      doc.on('update', notice);
      const result = doc.transact(() => change(doc), ORIGIN);
      doc.off('update', notice);
      if (!changed) return result;

      // Nothing here ever removes an element, so fewer than before means a bad read.
      const had = project.canvasLayout?.elements?.length ?? 0;
      if (getYDocElements(doc).length < had) throw new Error('refusing to save: elements are missing from the rebuilt document');

      const state = uint8ArrayToBase64(Y.encodeStateAsUpdate(doc));
      const now = new Date().toISOString();
      const { data: written, error: saveError } = await supabase.from('cxd_projects').update({
        yjs_state: state,
        project_data: { ...mergeProjectWithDoc(project, yDocToProject(doc), now), [YJS_FINGERPRINT_FIELD]: fingerprintYjsState(state) },
        updated_at: now,
      }).eq('id', projectId).eq('updated_at', row.updated_at).select('id');
      if (saveError) throw new Error(`project save failed: ${saveError.message}`);
      if (!written?.length) continue;

      await tellOpenTabs(projectId, Y.encodeStateAsUpdate(doc, before));
      return result;
    } finally {
      doc.destroy();
    }
  }
  throw new ProjectBusyError('The project is being edited very actively.');
}

/** Over HTTP, so a short-lived server needs no socket. A tab that misses it re-merges when it reconnects. */
async function tellOpenTabs(projectId: string, update: Uint8Array): Promise<void> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''}`,
      },
      body: JSON.stringify({ messages: [{
        topic: `yjs:${projectId}`, event: 'yjs_sync', private: false,
        payload: { msgType: 'update', data: uint8ArrayToBase64(update), sender: ORIGIN },
      }] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.error('[connect] open tabs were not told:', response.status);
  } catch (e) {
    console.error('[connect] open tabs were not told:', (e as Error).message);
  }
}
