"use client";

// The assistant's message box: grows with the text, Shift+Enter for a new line,
// "@" to tag canvas elements by name.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AtSign, CheckSquare, Folder, Image as ImageIcon, Link2, Send, Square, StickyNote, Table2, Type, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { addSpoken, useDictation } from "@/hooks/use-dictation";
import { useCXDStore } from "@/store/cxd-store";
import type { CanvasElement } from "@/types/canvas-elements";
import {
  MAX_TAGS, elementPlace, elementTypeName, findTagQuery, insertTags, liveTags, removeTag, searchTaggable, tagLabel,
  type ElementTag,
} from "@/lib/ai/assistant-tags";
import { getElementTitle } from "@/utils/ai-context-aggregator";
import { DictationButton, DictationStatus } from "./dictation";

const MAX_HEIGHT_PX = 168;

const TYPE_ICONS: Record<string, typeof Square> = {
  Card: StickyNote, Text: Type, Task: CheckSquare, Board: Folder, Container: Square, Image: ImageIcon, Link: Link2, Table: Table2,
};

function TypeIcon({ element, className }: { element: CanvasElement; className?: string }) {
  const Icon = TYPE_ICONS[elementTypeName(element)] ?? Square;
  return <Icon className={className} aria-hidden />;
}

function readCanvas() {
  const state = useCXDStore.getState();
  return { elements: state.getCurrentProject()?.canvasLayout?.elements || [], boardId: state.activeBoardId ?? null };
}

interface AssistantComposerProps {
  value: string;
  onChange: (value: string) => void;
  tags: ElementTag[];
  onTagsChange: (tags: ElementTag[]) => void;
  onSubmit: () => void;
  placeholder: string;
  /** An answer is on its way: typing stays possible, sending waits. */
  busy: boolean;
  accentHue: number;
  canTag: boolean;
  /** What is selected on the canvas, offered as a one-click tag. */
  selectedIds: string[];
  onFocusChange: (focused: boolean) => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
}

export function AssistantComposer({
  value, onChange, tags, onTagsChange, onSubmit, placeholder, busy, accentHue, canTag, selectedIds, onFocusChange, inputRef,
}: AssistantComposerProps) {
  const listId = useId();
  const [query, setQuery] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const caretRef = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    if (!query) return [];
    const { elements, boardId } = readCanvas();
    return searchTaggable(elements, query.query, { boardId, selectedIds, excludeIds: tags.map((t) => t.id) })
      .map((el) => ({ el, title: getElementTitle(el), place: elementPlace(el, elements, boardId) }));
  }, [query, selectedIds, tags]);
  // A finished sentence after "@" is not a search any more.
  const open = !!query && canTag && (matches.length > 0 || !/\s/.test(query.query));

  const untagged = useMemo(() => {
    if (!canTag || selectedIds.length === 0) return [];
    const have = new Set(tags.map((t) => t.id));
    const selected = new Set(selectedIds);
    return searchTaggable(readCanvas().elements.filter((el) => selected.has(el.id) && !have.has(el.id)), "", { limit: MAX_TAGS });
  }, [canTag, selectedIds, tags]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, MAX_HEIGHT_PX)}px`;
    el.style.overflowY = el.scrollHeight + 2 > MAX_HEIGHT_PX ? "auto" : "hidden";
    if (caretRef.current !== null) {
      el.focus();
      el.setSelectionRange(caretRef.current, caretRef.current);
      caretRef.current = null;
    }
  }, [value, inputRef]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const change = (text: string, nextTags = tags) => {
    onChange(text);
    const live = liveTags(text, nextTags);
    if (live.length !== tags.length || nextTags !== tags) onTagsChange(live);
  };

  const dictation = useDictation((phrase) => change(addSpoken(value, phrase)));
  const submit = () => {
    if (busy) return;
    dictation.stop();
    onSubmit();
  };

  const updateQuery = (el: HTMLTextAreaElement) => {
    const next = canTag && tags.length < MAX_TAGS && el.selectionStart === el.selectionEnd ? findTagQuery(el.value, el.selectionStart) : null;
    // The caret resting right after a finished tag is not a new search.
    const done = next && tags.some((t) => `${next.query}`.startsWith(t.label));
    setQuery((prev) => {
      const resolved = done ? null : next;
      if (prev?.start === resolved?.start && prev?.query === resolved?.query) return prev;
      setActive(0);
      return resolved;
    });
  };

  const addTags = (elements: CanvasElement[], start: number, end: number) => {
    const added = elements.slice(0, MAX_TAGS - tags.length).map((el) => ({ id: el.id, label: tagLabel(el) }));
    if (added.length === 0) return;
    const next = insertTags(value, start, end, added.map((t) => t.label));
    caretRef.current = next.caret;
    setQuery(null);
    change(next.text, [...tags, ...added]);
  };

  const pick = (el: CanvasElement) => {
    if (query) addTags([el], query.start, query.start + query.query.length + 1);
  };

  const caret = () => inputRef.current?.selectionStart ?? value.length;

  // Hand the caret back to the message: left on the button that just vanished,
  // the next keys would be read as canvas shortcuts.
  const dropTag = (tag: ElementTag) => {
    const next = removeTag(value, tag);
    caretRef.current = next.length;
    change(next, tags.filter((t) => t.id !== tag.id));
  };

  const startTag = () => {
    const at = caret();
    const lead = at > 0 && !/[\s(]$/.test(value.slice(0, at)) ? " @" : "@";
    caretRef.current = at + lead.length;
    change(value.slice(0, at) + lead + value.slice(at));
    setActive(0);
    setQuery({ start: at + lead.length - 1, query: "" });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter while composing (Japanese, Chinese...) confirms the character, it does not send.
    if (e.nativeEvent.isComposing) return;
    if (open) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setQuery(null);
        return;
      }
      if (matches.length > 0) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          setActive((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
          return;
        }
        if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
          e.preventDefault();
          pick(matches[Math.min(active, matches.length - 1)].el);
          return;
        }
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const canSend = !!value.trim() && !busy;
  const live = useMemo(() => new Map(readCanvas().elements.map((el) => [el.id, el])), [tags]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative px-4 pt-2.5 pb-2 border-t border-border flex-shrink-0">
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Elements to tag"
          className="absolute bottom-full left-4 right-4 z-20 mb-1 max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-[#150d22] p-1 shadow-2xl"
          // Keep the caret in the message while clicking or scrolling the list.
          onMouseDown={(e) => e.preventDefault()}
        >
          {matches.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              {query?.query ? `Nothing on your canvas matches "${query.query}"` : "Nothing with a name on your canvas yet"}
            </p>
          ) : matches.map(({ el, title, place }, i) => (
            <button
              key={el.id}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onMouseMove={() => setActive(i)}
              onClick={() => pick(el)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm",
                i === active ? "bg-white/10 text-foreground" : "text-foreground/80",
              )}
            >
              <TypeIcon element={el} className="h-3.5 w-3.5 flex-shrink-0 text-violet-300" />
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <span className="max-w-[40%] flex-shrink-0 truncate text-[11px] text-muted-foreground">
                {elementTypeName(el)} · {place}
              </span>
            </button>
          ))}
        </div>
      )}

      {(tags.length > 0 || untagged.length > 0) && (
        <div className="mb-2 flex max-h-[68px] flex-wrap gap-1.5 overflow-y-auto">
          {tags.map((tag) => {
            const el = live.get(tag.id);
            return (
              <span
                key={tag.id}
                className="inline-flex h-7 max-w-[220px] items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 pl-2.5 pr-1 text-[11px] text-violet-100"
              >
                {el && <TypeIcon element={el} className="h-3 w-3 flex-shrink-0" />}
                <span className="truncate">{tag.label}</span>
                <button
                  type="button"
                  onClick={() => dropTag(tag)}
                  aria-label={`Remove tag ${tag.label}`}
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
          {untagged.length > 0 && tags.length < MAX_TAGS && (
            <button
              type="button"
              onClick={() => addTags(untagged, caret(), caret())}
              className="inline-flex h-7 max-w-[260px] items-center gap-1 rounded-full border border-dashed border-white/20 px-2.5 text-[11px] text-muted-foreground transition-colors hover:border-white/35 hover:text-foreground"
            >
              <AtSign className="h-3 w-3 flex-shrink-0" />
              <span className="truncate">
                {untagged.length === 1 ? `Tag ${getElementTitle(untagged[0])}` : `Tag ${untagged.length} selected`}
              </span>
            </button>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          aria-label="Message to the assistant"
          aria-autocomplete={canTag ? "list" : undefined}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && matches.length > 0 ? `${listId}-${Math.min(active, matches.length - 1)}` : undefined}
          onChange={(e) => {
            change(e.target.value);
            updateQuery(e.target);
          }}
          onSelect={(e) => updateQuery(e.currentTarget)}
          onFocus={() => { setFocused(true); onFocusChange(true); }}
          onBlur={() => { setFocused(false); onFocusChange(false); setQuery(null); }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className="flex-1 min-w-0 resize-none bg-white/5 border border-border/50 rounded-lg px-3 py-2 text-sm leading-5 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-transparent transition-[box-shadow,border-color]"
          style={{ "--tw-ring-color": `hsl(${accentHue} 40% 50%)` } as React.CSSProperties}
        />
        {canTag && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={startTag}
            disabled={tags.length >= MAX_TAGS}
            title="Tag an element (@)"
            aria-label="Tag an element"
            className="mb-px flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground disabled:opacity-40"
          >
            <AtSign className="h-4 w-4" />
          </button>
        )}
        <DictationButton dictation={dictation} className="mb-px" />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className={cn(
            "mb-px flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg transition-all",
            canSend ? "bg-primary/20 hover:bg-primary/30 text-primary" : "bg-white/5 text-muted-foreground/30 cursor-not-allowed",
          )}
          style={canSend ? { backgroundColor: `hsl(${accentHue} 30% 25% / 0.5)`, color: `hsl(${accentHue} 50% 70%)` } : undefined}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      <DictationStatus dictation={dictation} className="mt-1.5" />
      <p className={cn("mt-1 text-[11px] transition-colors", focused ? "text-muted-foreground" : "text-muted-foreground/60")}>
        {canTag ? "@ to tag an element · Shift+Enter for a new line" : "Shift+Enter for a new line"}
      </p>
    </div>
  );
}
