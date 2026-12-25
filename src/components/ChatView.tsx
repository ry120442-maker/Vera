import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  PanelLeft,
  Pencil,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type { Character, ChatMessage } from "../types";
import { compressImageFile } from "../lib/imageUtils";
import { CharacterAvatar } from "./CharacterAvatar";

interface ChatViewProps {
  characters: Character[];
  threads: Record<string, ChatMessage[]>;
  activeCharacterId: string | null;
  isGenerating: boolean;
  error: string | null;
  onSelectCharacter: (characterId: string) => void;
  onSendMessage: (characterId: string, text: string, imageDataUrl?: string) => void;
  onRequestPhoto: (characterId: string) => void;
  onStopGenerating: () => void;
  onEditMessage: (characterId: string, messageId: string, newText: string) => void;
  onDeleteMessage: (characterId: string, messageId: string) => void;
  onRegenerateLast: (characterId: string) => void;
  onResetThread: (characterId: string) => void;
  onRetryLastError: (characterId: string) => void;
  onEditCharacter: (character: Character) => void;
  onOpenLightbox: (url: string, caption?: string) => void;
  onBackToDiscover: () => void;
}

export function ChatView({
  characters,
  threads,
  activeCharacterId,
  isGenerating,
  error,
  onSelectCharacter,
  onSendMessage,
  onRequestPhoto,
  onStopGenerating,
  onEditMessage,
  onDeleteMessage,
  onRegenerateLast,
  onResetThread,
  onRetryLastError,
  onEditCharacter,
  onOpenLightbox,
  onBackToDiscover,
}: ChatViewProps) {
  const [draftText, setDraftText] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const [showProfilePanel, setShowProfilePanel] = useState(true);
  const [showMobileProfile, setShowMobileProfile] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [mobileShowList, setMobileShowList] = useState(!activeCharacterId);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeCharacter = characters.find((c) => c.id === activeCharacterId) || characters[0] || null;
  const activeMessages = activeCharacter ? threads[activeCharacter.id] || [] : [];

  useEffect(() => {
    if (activeCharacterId) {
      setMobileShowList(false);
    }
    setEditingMsgId(null);
    setConfirmReset(false);
    setUploadError(null);
  }, [activeCharacterId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeMessages.length, isGenerating, activeCharacter?.id]);

  // Sort sidebar characters: those with recent messages first, then default order
  const sidebarCharacters = [...characters].sort((a, b) => {
    const aMsgs = threads[a.id];
    const bMsgs = threads[b.id];
    const aTime = aMsgs && aMsgs.length > 0 ? aMsgs[aMsgs.length - 1].createdAt : 0;
    const bTime = bMsgs && bMsgs.length > 0 ? bMsgs[bMsgs.length - 1].createdAt : 0;
    return bTime - aTime;
  });

  async function handleImagePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsProcessingImage(true);
    try {
      const dataUrl = await compressImageFile(file, 960, 0.82);
      setAttachedImage(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "שגיאה בטעינת התמונה.");
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleSend() {
    if (!activeCharacter || isGenerating) return;
    const text = draftText.trim();
    if (!text && !attachedImage) return;

    onSendMessage(activeCharacter.id, text, attachedImage || undefined);
    setDraftText("");
    setAttachedImage(null);
    setUploadError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleTextareaChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setDraftText(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 132)}px`;
  }

  function beginEdit(msg: ChatMessage) {
    setEditingMsgId(msg.id);
    setEditingText(msg.text);
  }

  function commitEdit(msgId: string) {
    if (!activeCharacter) return;
    const trimmed = editingText.trim();
    if (!trimmed) return;
    onEditMessage(activeCharacter.id, msgId, trimmed);
    setEditingMsgId(null);
    setEditingText("");
  }

  function formatTime(ts: number): string {
    if (!Number.isFinite(ts)) return "";
    try {
      return new Intl.DateTimeFormat("he-IL", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(ts));
    } catch {
      return "";
    }
  }

  const lastMessage = activeMessages[activeMessages.length - 1];
  const canRegenerate =
    Boolean(activeCharacter) &&
    !isGenerating &&
    activeMessages.length >= 2 &&
    lastMessage?.role === "assistant";

  if (!activeCharacter) {
    return (
      <div className="max-w-lg mx-auto py-24 px-6 text-center bg-white">
        <p className="text-lg font-display font-bold text-neutral-900">
          אין דמויות זמינות כרגע
        </p>
        <button
          type="button"
          onClick={onBackToDiscover}
          className="mt-4 min-h-[44px] px-5 rounded-lg bg-[#d6284f] text-white text-sm font-medium cursor-pointer"
        >
          חזור לגלריה
        </button>
      </div>
    );
  }

  const profileContent = (
    <div className="h-full overflow-y-auto bg-white p-5 space-y-5">
      <div
        onClick={() => onOpenLightbox(activeCharacter.imageUrl, `${activeCharacter.name} — ${activeCharacter.heightLabel}`)}
        className="w-full aspect-[3/4] rounded-xl overflow-hidden bg-neutral-100 cursor-zoom-in"
      >
        <CharacterAvatar
          src={activeCharacter.imageUrl}
          alt={activeCharacter.name}
          name={activeCharacter.name}
          className="w-full h-full"
        />
      </div>

      <div className="space-y-1">
        <h3 className="text-2xl font-bold font-display text-neutral-900">
          {activeCharacter.name}, <span className="font-sans text-lg font-semibold tabular-nums">{activeCharacter.age}</span>
        </h3>
        <p className="text-xs text-neutral-500">
          {activeCharacter.heightLabel} · {activeCharacter.buildLabel} · {activeCharacter.origin}
        </p>
      </div>

      <div className="space-y-3 pt-3 border-t border-neutral-100 text-sm text-neutral-700 leading-relaxed">
        <p>{activeCharacter.bio}</p>
        <div className="text-xs text-neutral-600 space-y-2 pt-2">
          <p>
            <strong className="font-semibold text-neutral-900">אופי:</strong>{" "}
            {activeCharacter.personality}
          </p>
          <p>
            <strong className="font-semibold text-neutral-900">סגנון שיחה:</strong>{" "}
            {activeCharacter.speakingStyle}
          </p>
        </div>
      </div>

      {activeCharacter.gallery && activeCharacter.gallery.length > 1 && (
        <div className="pt-4 border-t border-neutral-100 space-y-2.5">
          <div className="text-xs font-semibold text-neutral-900">אלבום תמונות</div>
          <div className="grid grid-cols-2 gap-2">
            {activeCharacter.gallery.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => onOpenLightbox(photo.url, photo.label)}
                className="group relative aspect-[3/4] rounded-lg overflow-hidden bg-neutral-100 cursor-zoom-in"
                title={photo.label}
              >
                <CharacterAvatar
                  src={photo.url}
                  alt={photo.label}
                  name={activeCharacter.name}
                  className="w-full h-full"
                  imgClassName="transition-transform duration-200 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="pt-4 border-t border-neutral-100 space-y-2">
        {activeCharacter.isCustom && (
          <button
            type="button"
            onClick={() => onEditCharacter(activeCharacter)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs font-medium text-neutral-800 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>ערוך פרטי דמות ותמונה</span>
          </button>
        )}

        {confirmReset ? (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-2">
            <p className="text-xs text-rose-900 font-medium">
              לאפס את כל השיחה עם {activeCharacter.name}?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetThread(activeCharacter.id);
                  setConfirmReset(false);
                }}
                className="flex-1 min-h-[36px] rounded-md bg-rose-700 text-white text-xs font-medium cursor-pointer"
              >
                כן, אפס
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 min-h-[36px] rounded-md border border-neutral-200 bg-white text-neutral-700 text-xs font-medium cursor-pointer"
              >
                ביטול
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 hover:border-rose-300 hover:text-rose-700 text-xs font-medium text-neutral-600 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>התחל שיחה מחדש</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100vh-64px)] supports-[height:100dvh]:h-[calc(100dvh-64px)] w-full bg-white flex overflow-hidden border-t border-neutral-100">
      {/* Right Sidebar: Conversations List (RTL start) */}
      <aside
        className={`${
          mobileShowList ? "flex" : "hidden"
        } md:flex flex-col w-full md:w-72 lg:w-80 shrink-0 border-l border-neutral-100 bg-white`}
        aria-label="רשימת שיחות"
      >
        <div className="px-4 py-3.5 border-b border-neutral-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-900">שיחות</h2>
          <button
            type="button"
            onClick={onBackToDiscover}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            כל הדמויות
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
          {sidebarCharacters.map((char) => {
            const msgs = threads[char.id] || [];
            const latest = msgs[msgs.length - 1];
            const isActive = char.id === activeCharacter.id;
            const previewText = latest
              ? latest.imageDataUrl && !latest.text
                ? "תמונה נשלחה"
                : latest.text
              : char.firstMessage;

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => {
                  onSelectCharacter(char.id);
                  setMobileShowList(false);
                }}
                className={`w-full text-right px-4 py-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isActive ? "bg-neutral-100/85" : "hover:bg-neutral-50"
                }`}
              >
                <CharacterAvatar
                  src={char.imageUrl}
                  alt={char.name}
                  name={char.name}
                  className="w-12 h-12 rounded-full shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-neutral-900 truncate">
                      {char.name}
                    </span>
                    {latest && (
                      <span className="text-[11px] text-neutral-400 tabular-nums shrink-0">
                        {formatTime(latest.createdAt)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                    {char.heightLabel} · {char.archetype === "giant" ? "שרירית וחזקה" : "רכה וללא שרירים"}
                  </div>
                  <p className="text-xs text-neutral-600 truncate mt-0.5">
                    {previewText}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center: Main Chat Pane */}
      <section
        className={`${
          mobileShowList ? "hidden" : "flex"
        } md:flex flex-col flex-1 min-w-0 bg-white`}
      >
        {/* Chat Header */}
        <header className="px-4 sm:px-6 h-16 shrink-0 border-b border-neutral-100 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileShowList(true)}
              className="md:hidden min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              aria-label="חזרה לרשימת השיחות"
            >
              <ArrowRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setShowMobileProfile(true);
                } else {
                  setShowProfilePanel((prev) => !prev);
                }
              }}
              className="flex items-center gap-3 min-w-0 text-right cursor-pointer"
            >
              <CharacterAvatar
                src={activeCharacter.imageUrl}
                alt={activeCharacter.name}
                name={activeCharacter.name}
                className="w-10 h-10 rounded-full shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-base font-bold font-display text-neutral-900 leading-tight truncate">
                  {activeCharacter.name}
                </h2>
                <p className="text-xs text-neutral-500 truncate">
                  {activeCharacter.heightLabel} · {activeCharacter.buildLabel}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setShowMobileProfile(true);
                } else {
                  setShowProfilePanel((prev) => !prev);
                }
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
              aria-label="הצג פרטי דמות"
              title="פרטי דמות"
            >
              <PanelLeft className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 space-y-5 bg-white">
          <div className="max-w-3xl mx-auto space-y-5">
            {activeMessages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isEditing = editingMsgId === msg.id;
              const isLatestAssistant =
                !isUser && idx === activeMessages.length - 1 && canRegenerate;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-start" : "items-end"} group animate-fade-in`}
                >
                  <div
                    className={`flex items-end gap-2.5 max-w-[88%] sm:max-w-[76%] ${
                      isUser ? "flex-row" : "flex-row-reverse"
                    }`}
                  >
                    {!isUser && (
                      <CharacterAvatar
                        src={activeCharacter.imageUrl}
                        alt={activeCharacter.name}
                        name={activeCharacter.name}
                        className="w-8 h-8 rounded-full shrink-0 mb-0.5"
                      />
                    )}

                    <div
                      className={`rounded-2xl overflow-hidden ${
                        isUser
                          ? "bg-[#d6284f] text-white rounded-br-sm"
                          : "bg-neutral-100 text-neutral-900 rounded-bl-sm"
                      } ${msg.imageDataUrl && !msg.text && !isEditing ? "p-1.5" : "px-4 py-3"}`}
                    >
                      {msg.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(msg.imageDataUrl!, msg.text || undefined)}
                          className={`block overflow-hidden rounded-xl cursor-zoom-in ${
                            msg.text || isEditing ? "mb-2.5" : ""
                          }`}
                        >
                          <img
                            src={msg.imageDataUrl}
                            alt="תמונה שנשלחה בצ׳אט"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="max-h-72 w-auto max-w-full object-cover rounded-xl"
                          />
                        </button>
                      )}

                      {isEditing ? (
                        <div className="space-y-2.5 min-w-[220px] sm:min-w-[320px]">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={Math.max(3, Math.ceil(editingText.length / 42))}
                            autoFocus
                            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:outline-none focus:border-neutral-900 resize-y leading-relaxed"
                            aria-label="עריכת הודעה"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => commitEdit(msg.id)}
                              className="min-h-[36px] px-3.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>שמור</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingText("");
                              }}
                              className="min-h-[36px] px-3.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-medium cursor-pointer"
                            >
                              ביטול
                            </button>
                          </div>
                        </div>
                      ) : (
                        msg.text && (
                          <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )
                      )}
                    </div>
                  </div>

                  {/* Quiet inline metadata & edit controls */}
                  {!isEditing && (
                    <div
                      className={`mt-1 flex items-center gap-3 text-[11px] text-neutral-400 ${
                        isUser ? "pr-1" : "pl-10"
                      }`}
                    >
                      <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                      {msg.isEdited && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>נערך</span>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => beginEdit(msg)}
                        className="text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1 py-0.5 transition-colors cursor-pointer"
                        title="ערוך את הטקסט"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>ערוך</span>
                      </button>

                      {isLatestAssistant && (
                        <button
                          type="button"
                          onClick={() => onRegenerateLast(activeCharacter.id)}
                          className="text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1 py-0.5 transition-colors cursor-pointer"
                          title="קבל תשובה אחרת"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>נסה שוב</span>
                        </button>
                      )}

                      {activeMessages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(activeCharacter.id, msg.id)}
                          className="text-neutral-400 hover:text-rose-700 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 inline-flex items-center gap-1 py-0.5 transition-opacity cursor-pointer"
                          title="מחק הודעה"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Loading indicator (only before first streamed chunk/photo arrives) */}
            {isGenerating && lastMessage?.role !== "assistant" && (
              <div className="flex items-end gap-2.5 flex-row-reverse justify-start">
                <CharacterAvatar
                  src={activeCharacter.imageUrl}
                  alt={activeCharacter.name}
                  name={activeCharacter.name}
                  className="w-8 h-8 rounded-full shrink-0"
                />
                <div className="px-4 py-3 rounded-2xl rounded-bl-sm bg-neutral-100 text-neutral-600 text-sm inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-neutral-500" />
                  <span>{activeCharacter.name} כותבת...</span>
                </div>
              </div>
            )}

            {/* Error banner with retry */}
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-rose-800">{error}</span>
                <button
                  type="button"
                  onClick={() => onRetryLastError(activeCharacter.id)}
                  className="min-h-[34px] px-3 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium cursor-pointer"
                >
                  נסה שוב
                </button>
              </div>
            )}

            {/* Quick Starter Prompts when conversation is fresh */}
            {activeMessages.length <= 1 && !isGenerating && activeCharacter.starterPrompts.length > 0 && (
              <div className="pt-4 space-y-2">
                <p className="text-xs text-neutral-500">רעיונות מהירים להתחיל:</p>
                <div className="flex flex-wrap gap-2">
                  {activeCharacter.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendMessage(activeCharacter.id, prompt)}
                      className="text-right px-3.5 py-2 rounded-lg border border-neutral-200 hover:border-neutral-900 bg-white text-xs text-neutral-800 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer */}
        <footer className="shrink-0 px-3 sm:px-6 py-3 bg-white border-t border-neutral-100">
          <div className="max-w-3xl mx-auto space-y-2">
            {uploadError && (
              <p className="text-xs text-rose-700 font-medium px-1">{uploadError}</p>
            )}

            {attachedImage && (
              <div className="relative inline-flex items-center p-1.5 rounded-xl border border-neutral-200 bg-neutral-50">
                <img
                  src={attachedImage}
                  alt="תצוגה מקדימה לתמונה שתצורף"
                  className="h-20 w-20 object-cover rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="absolute -top-2 -left-2 w-6 h-6 rounded-full bg-neutral-900 text-white flex items-center justify-center hover:bg-rose-700 transition-colors cursor-pointer"
                  aria-label="הסר תמונה"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImagePicked}
                className="hidden"
                aria-label="העלאת תמונה לצ׳אט"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingImage || isGenerating}
                className="min-h-[46px] min-w-[46px] shrink-0 flex items-center justify-center rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 hover:text-neutral-900 transition-colors disabled:opacity-50 cursor-pointer"
                aria-label="העלה תמונה מהגלריה"
                title="העלה תמונה מהגלריה"
              >
                {isProcessingImage ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ImagePlus className="w-5 h-5" strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={() => onRequestPhoto(activeCharacter.id)}
                disabled={isGenerating}
                className="min-h-[46px] min-w-[46px] shrink-0 flex items-center justify-center rounded-xl border border-neutral-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-neutral-700 hover:text-[#d6284f] transition-colors disabled:opacity-50 cursor-pointer"
                aria-label="בקש תמונה מהדמות"
                title={`בקש תמונה מ${activeCharacter.name}`}
              >
                <Camera className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <div className="flex-1 min-w-0 rounded-xl border border-neutral-200 focus-within:border-neutral-900 bg-neutral-50/60 focus-within:bg-white transition-colors px-3.5 py-2.5 flex items-center">
                <textarea
                  ref={textareaRef}
                  value={draftText}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  placeholder={`כתוב הודעה ל${activeCharacter.name}...`}
                  className="w-full bg-transparent text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none resize-none max-h-[132px] leading-snug"
                />
              </div>

              {isGenerating ? (
                <button
                  type="button"
                  onClick={onStopGenerating}
                  className="min-h-[46px] min-w-[46px] shrink-0 flex items-center justify-center rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer"
                  aria-label="עצור תגובה"
                  title="עצור תגובה"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!draftText.trim() && !attachedImage}
                  className="min-h-[46px] min-w-[46px] shrink-0 flex items-center justify-center rounded-xl bg-[#d6284f] hover:bg-[#b81f42] text-white transition-colors disabled:opacity-40 cursor-pointer"
                  aria-label="שלח הודעה"
                >
                  <Send className="w-4 h-4 -scale-x-100" />
                </button>
              )}
            </div>
          </div>
        </footer>
      </section>

      {/* Left Profile Panel (Desktop) */}
      {showProfilePanel && (
        <aside
          className="hidden lg:block w-72 xl:w-80 shrink-0 border-r border-neutral-100 bg-white"
          aria-label="פרטי הדמות"
        >
          {profileContent}
        </aside>
      )}

      {/* Mobile Profile Drawer */}
      {showMobileProfile && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/45 flex justify-end"
          onClick={() => setShowMobileProfile(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-[88vw] max-w-sm h-full bg-white flex flex-col animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-100">
              <span className="text-sm font-semibold text-neutral-900">פרטי הדמות</span>
              <button
                type="button"
                onClick={() => setShowMobileProfile(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                aria-label="סגור"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{profileContent}</div>
          </div>
        </div>
      )}
    </div>
  );
}
