import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { Character, ChatMessage, SuggestedCharacterDraft, ViewTab } from "./types";
import {
  DEFAULT_CHARACTERS,
  GIANT_PORTRAIT_POOL,
  PETITE_PORTRAIT_POOL,
  SUGGESTED_SCENARIOS,
} from "./data/characters";
import {
  deleteCustomCharacter,
  loadAllThreads,
  loadCustomCharacters,
  saveCustomCharacter,
  saveThread,
} from "./lib/storage";
import { DiscoverView } from "./components/DiscoverView";
import { ChatView } from "./components/ChatView";
import { SuggestionsView } from "./components/SuggestionsView";
import { CreateCharacterModal } from "./components/CreateCharacterModal";
import { ImageLightbox } from "./components/ImageLightbox";
import { ErrorBoundary } from "./components/ErrorBoundary";

function makeInitialMessage(character: Character): ChatMessage {
  return {
    id: `welcome-${character.id}-${Date.now()}`,
    role: "assistant",
    text: character.firstMessage,
    createdAt: Date.now(),
  };
}

export default function App() {
  const [view, setView] = useState<ViewTab>("discover");
  const [customCharacters, setCustomCharacters] = useState<Character[]>([]);
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({});
  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(
    DEFAULT_CHARACTERS[0].id
  );
  const [isLoaded, setIsLoaded] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [generateBatchError, setGenerateBatchError] = useState<string | null>(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [initialDraft, setInitialDraft] = useState<SuggestedCharacterDraft | null>(null);

  const [lightbox, setLightbox] = useState<{ url: string; caption?: string } | null>(null);

  // Track latest threads ref for async API retries without stale closure
  const threadsRef = useRef(threads);
  threadsRef.current = threads;

  // Abort controller for cancelling hung/in-flight chat streams cleanly
  const abortControllerRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<number | null>(null);

  function cancelInFlightStream() {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }

  useEffect(() => {
    return () => cancelInFlightStream();
  }, []);

  const allCharacters = useMemo(
    () => [...customCharacters, ...DEFAULT_CHARACTERS],
    [customCharacters]
  );

  // Hydrate persisted characters and chat threads from IndexedDB
  useEffect(() => {
    let mounted = true;
    Promise.all([loadCustomCharacters(), loadAllThreads()])
      .then(([chars, storedThreads]) => {
        if (!mounted) return;
        setCustomCharacters(chars);
        setThreads(storedThreads);
        setIsLoaded(true);
      })
      .catch(() => {
        if (mounted) setIsLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  function ensureThread(characterId: string): ChatMessage[] {
    const existing = threadsRef.current[characterId];
    if (existing && existing.length > 0) return existing;
    const character = allCharacters.find((c) => c.id === characterId);
    if (!character) return [];
    const initial = [makeInitialMessage(character)];
    setThreads((prev) => {
      const next = { ...prev, [characterId]: initial };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, initial);
    return initial;
  }

  async function requestCharacterReply(
    character: Character,
    history: ChatMessage[],
    forcePhoto = false
  ) {
    cancelInFlightStream();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let didTimeout = false;

    timeoutRef.current = window.setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, 18000);

    setIsGenerating(true);
    setChatError(null);

    const streamingMsgId = `msg-ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let messageInserted = false;
    let accumulatedText = "";
    let attachedPhotoUrl: string | undefined;

    const upsertStreamingMessage = (text: string, photoUrl?: string) => {
      const msg: ChatMessage = {
        id: streamingMsgId,
        role: "assistant",
        text,
        imageDataUrl: photoUrl,
        createdAt: Date.now(),
      };
      const base = messageInserted
        ? (threadsRef.current[character.id] || history).map((m) =>
            m.id === streamingMsgId ? msg : m
          )
        : [...(threadsRef.current[character.id] || history), msg];
      messageInserted = true;
      setThreads((prev) => {
        const next = { ...prev, [character.id]: base };
        threadsRef.current = next;
        return next;
      });
      return base;
    };

    const removeEmptyStreamingMessage = () => {
      if (!messageInserted || accumulatedText.trim() || attachedPhotoUrl) return;
      const cleaned = (threadsRef.current[character.id] || history).filter(
        (m) => m.id !== streamingMsgId
      );
      setThreads((prev) => {
        const next = { ...prev, [character.id]: cleaned };
        threadsRef.current = next;
        return next;
      });
    };

    const parseSseBlock = (rawBlock: string): string | null => {
      const line = rawBlock.split("\n").find((l) => l.startsWith("data:"));
      if (!line) return null;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) return null;
      try {
        const event = JSON.parse(jsonStr) as {
          type: "photo" | "delta" | "reset" | "done" | "error";
          url?: string;
          text?: string;
          error?: string;
        };

        if (event.type === "photo" && event.url) {
          attachedPhotoUrl = event.url;
          upsertStreamingMessage(accumulatedText, attachedPhotoUrl);
        } else if (event.type === "delta" && event.text) {
          accumulatedText += event.text;
          upsertStreamingMessage(accumulatedText, attachedPhotoUrl);
        } else if (event.type === "reset" && typeof event.text === "string") {
          accumulatedText = event.text;
          upsertStreamingMessage(accumulatedText, attachedPhotoUrl);
        } else if (event.type === "error") {
          return event.error || "שגיאה בקבלת תשובה מהדמות.";
        }
      } catch {
        // Ignore malformed SSE chunk
      }
      return null;
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          character: {
            name: character.name,
            age: character.age,
            archetype: character.archetype,
            heightLabel: character.heightLabel,
            buildLabel: character.buildLabel,
            origin: character.origin,
            tagline: character.tagline,
            bio: character.bio,
            personality: character.personality,
            speakingStyle: character.speakingStyle,
            appearanceNotes: character.appearanceNotes,
            imageUrl: character.imageUrl,
            gallery: character.gallery,
          },
          messages: history.map((m) => ({
            role: m.role,
            text: m.text || "",
            imageDataUrl: m.imageDataUrl,
            isEdited: m.isEdited,
          })),
          requestPhoto: forcePhoto,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "שגיאה בקבלת תשובה מהדמות.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let streamError: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";

        for (const rawBlock of parts) {
          const maybeErr = parseSseBlock(rawBlock);
          if (maybeErr) streamError = maybeErr;
        }
      }

      if (buffer.trim()) {
        const maybeErr = parseSseBlock(buffer);
        if (maybeErr) streamError = maybeErr;
      }

      if (streamError && !accumulatedText.trim() && !attachedPhotoUrl) {
        throw new Error(streamError);
      }

      if (messageInserted && (accumulatedText.trim() || attachedPhotoUrl)) {
        const finalThread = threadsRef.current[character.id] || history;
        void saveThread(character.id, finalThread);
      } else {
        throw new Error("הדמות לא החזירה תשובה. נסה לשלוח שוב.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (messageInserted && (accumulatedText.trim() || attachedPhotoUrl)) {
          void saveThread(character.id, threadsRef.current[character.id] || history);
        } else {
          removeEmptyStreamingMessage();
        }
        if (didTimeout) {
          setChatError("התגובה התעכבה יותר מדי. נסה לשלוח שוב.");
        }
        return;
      }
      removeEmptyStreamingMessage();
      setChatError(
        err instanceof Error ? err.message : "אירעה שגיאה בעת יצירת תשובה. נסה שוב."
      );
    } finally {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsGenerating(false);
    }
  }

  function handleStopGenerating() {
    cancelInFlightStream();
    setIsGenerating(false);
  }

  function handleStartChat(characterId: string) {
    cancelInFlightStream();
    setIsGenerating(false);
    ensureThread(characterId);
    setActiveCharacterId(characterId);
    setChatError(null);
    setView("chats");
  }

  function handleSendMessage(
    characterId: string,
    text: string,
    imageDataUrl?: string,
    forcePhoto = false
  ) {
    const character = allCharacters.find((c) => c.id === characterId);
    if (!character || isGenerating) return;

    const currentHistory = ensureThread(characterId);
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      text,
      imageDataUrl,
      createdAt: Date.now(),
    };
    const updatedHistory = [...currentHistory, userMsg];

    setThreads((prev) => {
      const next = { ...prev, [characterId]: updatedHistory };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, updatedHistory);
    void requestCharacterReply(character, updatedHistory, forcePhoto);
  }

  function handleRequestPhoto(characterId: string) {
    handleSendMessage(characterId, "תשלחי לי תמונה שלך עכשיו", undefined, true);
  }

  function handleEditMessage(characterId: string, messageId: string, newText: string) {
    const current = threadsRef.current[characterId] || [];
    const updated = current.map((msg) =>
      msg.id === messageId ? { ...msg, text: newText, isEdited: true } : msg
    );
    setThreads((prev) => {
      const next = { ...prev, [characterId]: updated };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, updated);
  }

  function handleDeleteMessage(characterId: string, messageId: string) {
    const current = threadsRef.current[characterId] || [];
    const updated = current.filter((msg) => msg.id !== messageId);
    setThreads((prev) => {
      const next = { ...prev, [characterId]: updated };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, updated);
  }

  function handleRegenerateLast(characterId: string) {
    const character = allCharacters.find((c) => c.id === characterId);
    if (!character || isGenerating) return;
    const current = threadsRef.current[characterId] || [];
    if (current.length < 2 || current[current.length - 1].role !== "assistant") return;

    const trimmed = current.slice(0, -1);
    setThreads((prev) => {
      const next = { ...prev, [characterId]: trimmed };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, trimmed);
    void requestCharacterReply(character, trimmed);
  }

  function handleRetryLastError(characterId: string) {
    const character = allCharacters.find((c) => c.id === characterId);
    if (!character || isGenerating) return;
    const current = threadsRef.current[characterId] || [];
    if (current.length === 0) return;
    void requestCharacterReply(character, current);
  }

  function handleResetThread(characterId: string) {
    cancelInFlightStream();
    setIsGenerating(false);
    const character = allCharacters.find((c) => c.id === characterId);
    if (!character) return;
    const resetMsgs = [makeInitialMessage(character)];
    setChatError(null);
    setThreads((prev) => {
      const next = { ...prev, [characterId]: resetMsgs };
      threadsRef.current = next;
      return next;
    });
    void saveThread(characterId, resetMsgs);
  }

  function handleLaunchScenario(characterId: string, prompt: string) {
    setActiveCharacterId(characterId);
    setChatError(null);
    setView("chats");
    handleSendMessage(characterId, prompt);
  }

  async function handleSaveCustomCharacter(character: Character) {
    const isEditing = customCharacters.some((c) => c.id === character.id);
    setCustomCharacters((prev) =>
      isEditing
        ? prev.map((c) => (c.id === character.id ? character : c))
        : [character, ...prev]
    );
    await saveCustomCharacter(character);

    setIsCreateModalOpen(false);
    setEditingCharacter(null);
    setInitialDraft(null);

    if (!isEditing) {
      const initial = [makeInitialMessage(character)];
      setThreads((prev) => {
        const next = { ...prev, [character.id]: initial };
        threadsRef.current = next;
        return next;
      });
      await saveThread(character.id, initial);
      setActiveCharacterId(character.id);
      setView("chats");
    }
  }

  async function handleDeleteCustomCharacter(characterId: string) {
    setCustomCharacters((prev) => prev.filter((c) => c.id !== characterId));
    setThreads((prev) => {
      const next = { ...prev };
      delete next[characterId];
      threadsRef.current = next;
      return next;
    });
    await deleteCustomCharacter(characterId);
    if (activeCharacterId === characterId) {
      setActiveCharacterId(DEFAULT_CHARACTERS[0].id);
    }
  }

  async function handleGenerateMoreCharacters(
    filter: "all" | "giant" | "petite" | "dominant" | "custom"
  ) {
    if (isGeneratingBatch) return;
    setIsGeneratingBatch(true);
    setGenerateBatchError(null);

    try {
      const apiFilter = filter === "custom" ? "all" : filter;
      const existingNames = allCharacters.map((c) => c.name);
      const res = await fetch("/api/generate-characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          count: 6,
          filter: apiFilter,
          existingNames,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        characters?: Array<{
          name?: string;
          age?: number;
          archetype?: "giant" | "petite";
          isDominant?: boolean;
          origin?: string;
          tagline?: string;
          bio?: string;
          personality?: string;
          speakingStyle?: string;
          appearanceNotes?: string;
          firstMessage?: string;
          starterPrompts?: string[];
        }>;
        error?: string;
      };

      if (!res.ok || !Array.isArray(data.characters) || data.characters.length === 0) {
        throw new Error(data.error || "לא ניתן היה ליצור דמויות חדשות כרגע. נסה שוב.");
      }

      let giantIdx = customCharacters.filter((c) => c.archetype === "giant").length;
      let petiteIdx = customCharacters.filter((c) => c.archetype === "petite").length;
      const now = Date.now();

      const created: Character[] = data.characters.map((raw, idx) => {
        const archetype: "giant" | "petite" =
          apiFilter === "giant"
            ? "giant"
            : apiFilter === "petite"
              ? "petite"
              : raw.archetype === "petite"
                ? "petite"
                : "giant";

        const pool = archetype === "giant" ? GIANT_PORTRAIT_POOL : PETITE_PORTRAIT_POOL;
        const poolIdx = archetype === "giant" ? giantIdx++ : petiteIdx++;
        const imageUrl = pool[poolIdx % pool.length];
        const safeName = (raw.name || `דמות ${now % 1000}`).trim();
        const safeAge = Math.max(22, Math.min(35, Math.round(Number(raw.age) || 25)));
        const isDominant = apiFilter === "dominant" ? true : Boolean(raw.isDominant);

        return {
          id: `gen-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          name: safeName,
          age: safeAge,
          archetype,
          heightLabel: archetype === "giant" ? "100 מ׳" : "1.50 מ׳",
          buildLabel:
            archetype === "giant"
              ? isDominant
                ? "שרירית, סמכותית ודומיננטית"
                : "אתלטית, חזקה ושרירית"
              : isDominant
                ? "רכה, שנונה ודומיננטית"
                : "רכה וטבעית ללא שרירים",
          origin: (raw.origin || "תל אביב, ישראל").trim(),
          tagline: (raw.tagline || "דמות ריאליסטית חדשה לשיחה פתוחה").trim(),
          bio: (raw.bio || "").trim(),
          personality: (raw.personality || "ישירה, חמה וקשובה").trim(),
          speakingStyle: (raw.speakingStyle || "קצרה, טבעית וזורמת").trim(),
          appearanceNotes: (raw.appearanceNotes || "").trim(),
          firstMessage: (raw.firstMessage || `היי! אני ${safeName}. על מה בא לך לדבר?`).trim(),
          starterPrompts: Array.isArray(raw.starterPrompts) && raw.starterPrompts.length > 0
            ? raw.starterPrompts.slice(0, 3)
            : ["תשלחי לי תמונה שלך", "ספרי לי קצת על עצמך", "מה בא לך לעשות היום?"],
          imageUrl,
          gallery: [
            {
              id: `gen-photo-${now}-${idx}`,
              url: imageUrl,
              label: `תמונה שלי`,
              style: "swimwear",
            },
          ],
          isDominant,
          isCustom: true,
          createdAt: now - idx,
        };
      });

      setCustomCharacters((prev) => [...created, ...prev]);
      await Promise.all(created.map((char) => saveCustomCharacter(char)));
    } catch (err) {
      setGenerateBatchError(
        err instanceof Error ? err.message : "אירעה שגיאה ביצירת דמויות חדשות. נסה שוב."
      );
    } finally {
      setIsGeneratingBatch(false);
    }
  }

  function openCreateNew() {
    setEditingCharacter(null);
    setInitialDraft(null);
    setIsCreateModalOpen(true);
  }

  function openEditCustom(character: Character) {
    setEditingCharacter(character);
    setInitialDraft(null);
    setIsCreateModalOpen(true);
  }

  function openFromDraft(draft: SuggestedCharacterDraft) {
    setEditingCharacter(null);
    setInitialDraft(draft);
    setIsCreateModalOpen(true);
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-neutral-100">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6 sm:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setView("discover")}
            className="text-2xl font-bold font-display tracking-tight text-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            וֵרָה
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="flex items-center gap-5 sm:gap-8" aria-label="ניווט ראשי">
            {(
              [
                { id: "discover", label: "גילוי" },
                { id: "chats", label: "צ׳אטים" },
                { id: "suggestions", label: "הצעות" },
              ] as const
            ).map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "chats" && activeCharacterId) {
                      ensureThread(activeCharacterId);
                    }
                    setView(item.id);
                  }}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? "border-[#d6284f] text-neutral-900"
                      : "border-transparent text-neutral-500 hover:text-neutral-900"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={openCreateNew}
              className="min-h-[40px] px-3.5 sm:px-4 rounded-lg bg-[#d6284f] hover:bg-[#b81f42] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>צור דמות</span>
            </button>
          </div>
        </div>
      </header>

      {/* Active View */}
      {!isLoaded ? (
        <div className="flex-1 flex items-center justify-center bg-white py-20">
          <div className="w-6 h-6 border-2 border-neutral-200 border-t-[#d6284f] rounded-full animate-spin" />
        </div>
      ) : view === "discover" ? (
        <DiscoverView
          characters={allCharacters}
          threads={threads}
          isGeneratingMore={isGeneratingBatch}
          generateMoreError={generateBatchError}
          onGenerateMore={handleGenerateMoreCharacters}
          onStartChat={handleStartChat}
          onOpenCreate={openCreateNew}
          onEditCustom={openEditCustom}
          onDeleteCustom={handleDeleteCustomCharacter}
          onGoSuggestions={() => setView("suggestions")}
        />
      ) : view === "suggestions" ? (
        <SuggestionsView
          characters={allCharacters}
          scenarios={SUGGESTED_SCENARIOS}
          onLaunchScenario={handleLaunchScenario}
          onStartChat={handleStartChat}
          onUseDraft={openFromDraft}
        />
      ) : (
        <ErrorBoundary onReset={() => { cancelInFlightStream(); setIsGenerating(false); setChatError(null); }}>
          <ChatView
            characters={allCharacters}
            threads={threads}
            activeCharacterId={activeCharacterId}
            isGenerating={isGenerating}
            error={chatError}
            onSelectCharacter={(id) => {
              cancelInFlightStream();
              setIsGenerating(false);
              ensureThread(id);
              setActiveCharacterId(id);
              setChatError(null);
            }}
            onSendMessage={handleSendMessage}
            onRequestPhoto={handleRequestPhoto}
            onStopGenerating={handleStopGenerating}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onRegenerateLast={handleRegenerateLast}
            onResetThread={handleResetThread}
            onRetryLastError={handleRetryLastError}
            onEditCharacter={openEditCustom}
            onOpenLightbox={(url, caption) => setLightbox({ url, caption })}
            onBackToDiscover={() => {
              cancelInFlightStream();
              setIsGenerating(false);
              setView("discover");
            }}
          />
        </ErrorBoundary>
      )}

      {/* Character Creator / Editor Modal */}
      <CreateCharacterModal
        isOpen={isCreateModalOpen}
        editingCharacter={editingCharacter}
        initialDraft={initialDraft}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingCharacter(null);
          setInitialDraft(null);
        }}
        onSave={handleSaveCustomCharacter}
      />

      {/* Fullscreen Image Lightbox */}
      <ImageLightbox
        imageUrl={lightbox?.url || null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
