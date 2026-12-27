import { streamText, convertToModelMessages } from "ai";
import { NextResponse } from "next/server";
import { createClient } from "@/supabase/server";
import { assistantModel } from "@/lib/ai/provider-registry";
import { openAIGate, aiFailureResponse, settleAIFailure, type AIGate } from "@/lib/ai/ai-gate";
import { creditCostFor } from "@/lib/ai-credit-config";
import { getFaceSystemPrompt, getCoreSystemPrompt, getGeneralSystemPrompt, getCanvasSystemPrompt, getActiveFrameworksBlock, getAssistantFocusBlock, getTaggedElementsBlock } from "@/lib/ai/system-prompts";
import type { AIProjectContext, FaceContext } from "@/types/ai-types";
import { retrieveKnowledge, buildSearchQuery } from "@/lib/ai/knowledge-retrieval";

export const maxDuration = 60;

export async function POST(request: Request) {
  let gate: AIGate | null = null;

  try {
    // 1. Authenticate
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse request body (v6 sends UIMessages with parts[], plus extra body fields)
    const body = await request.json();
    const {
      messages: rawMessages,
      faceKey,
      projectContext,
      faceContext,
      canvasSelection,
      focus,
      taggedElements,
    }: {
      messages: Array<{ id?: string; role: string; parts?: Array<{ type: string; text?: string }>; content?: string }>;
      faceKey: string;
      projectContext: AIProjectContext;
      faceContext?: FaceContext;
      canvasSelection?: { count: number; titles: string[] };
      focus?: unknown;
      taggedElements?: unknown;
    } = body;

    if (!rawMessages || !faceKey || !projectContext) {
      return NextResponse.json(
        { error: "Missing required fields: messages, faceKey, projectContext" },
        { status: 400 },
      );
    }

    // 3. Plan, own key, limits and credits
    const access = await openAIGate(supabase, user.id, { route: "ai/chat", bucket: "chat", cost: creditCostFor("chat") });
    if (access instanceof NextResponse) return access;
    gate = access;

    // 4. Retrieve relevant knowledge context (non-blocking, graceful fallback)
    let knowledgeContextBlock = '';
    try {
      // Extract latest user message for semantic search
      const latestMessage = rawMessages
        .filter((m: { role: string }) => m.role === 'user')
        .pop();

      if (latestMessage) {
        const msg = latestMessage as { parts?: { type: string; text?: string }[]; content?: string };
        const messageText = msg.parts
          ?.filter((p) => p.type === 'text')
          .map((p) => p.text)
          .join(' ') || msg.content || '';

        const searchQuery = buildSearchQuery(messageText, {
          projectName: projectContext.projectName,
          coreMessage: projectContext.framing?.intentionCore?.coreMessage,
          faceKey,
        });

        const knowledge = await retrieveKnowledge(searchQuery, {
          matchCount: 3,           // Keep context window small
          similarityThreshold: 0.5,  // Lowered from 0.72 for better recall
        });

        console.log('[AI Chat] Knowledge retrieval results:', {
          resultCount: knowledge.retrievalMeta.resultCount,
          avgSimilarity: knowledge.retrievalMeta.avgSimilarity,
          queryUsed: knowledge.retrievalMeta.queryUsed.slice(0, 100),
        });

        knowledgeContextBlock = knowledge.contextBlock;
      }
    } catch (err) {
      // Knowledge retrieval failure must never block chat
      console.warn('[AI Chat] Knowledge retrieval failed, continuing without:', err);
    }

    // 5. Build system prompt based on faceKey (with knowledge context)
    let systemPrompt: string;
    if (faceKey === "general") {
      systemPrompt = getGeneralSystemPrompt(projectContext);
    } else if (faceKey === "core") {
      systemPrompt = getCoreSystemPrompt(projectContext);
    } else if (faceKey === "canvas") {
      systemPrompt = getCanvasSystemPrompt(projectContext, canvasSelection);
    } else if (faceContext) {
      systemPrompt = getFaceSystemPrompt(faceKey, faceContext, projectContext);
    } else {
      systemPrompt = getGeneralSystemPrompt(projectContext);
    }

    const focusBlock = getAssistantFocusBlock(focus);
    if (focusBlock) {
      systemPrompt += '\n\n' + focusBlock;
    }

    const taggedBlock = getTaggedElementsBlock(taggedElements);
    if (taggedBlock) {
      systemPrompt += '\n\n' + taggedBlock;
    }

    // Frameworks the project was built from: coaching briefs, resolved server-side.
    const frameworksBlock = getActiveFrameworksBlock(projectContext.frameworkIds);
    if (frameworksBlock) {
      systemPrompt += '\n\n' + frameworksBlock;
    }

    // Append knowledge context if available
    if (knowledgeContextBlock) {
      systemPrompt += '\n\n' + knowledgeContextBlock;
    }

    const { model, modelId } = assistantModel("chat", access.ownKey);

    // Convert UIMessages to ModelMessages for streamText
    const modelMessages = await convertToModelMessages(rawMessages as any);

    // 6. Stream the response. The timer has to beat maxDuration, or the platform
    // cuts the stream before the user can be told why it stopped.
    const abortController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => { timedOut = true; abortController.abort(); }, 55000);

    // Forward client disconnect (tab close, navigate away) to model so we stop billing tokens
    // and release the concurrency slot.
    const onAbort = () => {
      abortController.abort();
      clearTimeout(timeoutId);
      void access.release();
    };
    if (request.signal.aborted) {
      onAbort();
    } else {
      request.signal.addEventListener("abort", onAbort, { once: true });
    }

    // streamText delivers provider/stream failures to onError (they fire AFTER
    // the HTTP 200 status line is committed) rather than throwing — so an outage
    // yields an EMPTY stream, which the UI shows as a blank assistant bubble.
    // Track the error and say what happened in the text stream instead.
    let streamError: unknown = null;

    const result = streamText({
      model,
      system: systemPrompt,
      messages: modelMessages,
      abortSignal: abortController.signal,
      onError: ({ error }) => { streamError = error; },
    });

    // Pipe text deltas through manually. TextStreamChatTransport (client) reads
    // the body as raw UTF-8 text, so plain concatenated deltas are compatible.
    const encoder = new TextEncoder();
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        let answered = false;
        try {
          for await (const delta of result.textStream) {
            if (delta) answered = true;
            controller.enqueue(encoder.encode(delta));
          }
        } catch (err) {
          streamError = streamError ?? err;
        }
        clearTimeout(timeoutId);
        await access.release();
        if (request.signal.aborted) return;

        if (timedOut) streamError = new Error("The answer timed out");
        if (!streamError && !answered) streamError = new Error("The model returned an empty answer");
        if (streamError) {
          const { error } = await settleAIFailure(streamError, access, "ai/chat", "Something went wrong with that answer. Please try again.");
          controller.enqueue(encoder.encode(answered ? `\n\n${error}` : error));
        }
        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "x-ai-model": modelId,
        "x-own-key": access.ownKey ? "true" : "false",
      },
    });
  } catch (error) {
    return aiFailureResponse(error, gate, "ai/chat", "Something went wrong. Please try again.");
  }
}
