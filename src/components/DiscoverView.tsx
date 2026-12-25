import { useMemo, useState } from "react";
import { Loader2, MessageSquare, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import type { Character, ChatMessage } from "../types";
import { CharacterAvatar } from "./CharacterAvatar";

type FilterOption = "all" | "giant" | "petite" | "dominant" | "custom";

interface DiscoverViewProps {
  characters: Character[];
  threads: Record<string, ChatMessage[]>;
  isGeneratingMore: boolean;
  generateMoreError: string | null;
  onGenerateMore: (filter: FilterOption) => void;
  onStartChat: (characterId: string) => void;
  onOpenCreate: () => void;
  onEditCustom: (character: Character) => void;
  onDeleteCustom: (characterId: string) => void;
  onGoSuggestions: () => void;
}

export function DiscoverView({
  characters,
  threads,
  isGeneratingMore,
  generateMoreError,
  onGenerateMore,
  onStartChat,
  onOpenCreate,
  onEditCustom,
  onDeleteCustom,
  onGoSuggestions,
}: DiscoverViewProps) {
  const [filter, setFilter] = useState<FilterOption>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return characters.filter((char) => {
      if (filter === "giant" && char.archetype !== "giant") return false;
      if (filter === "petite" && char.archetype !== "petite") return false;
      if (filter === "dominant" && !char.isDominant) return false;
      if (filter === "custom" && !char.isCustom) return false;
      if (!q) return true;
      return (
        char.name.toLowerCase().includes(q) ||
        char.tagline.toLowerCase().includes(q) ||
        char.origin.toLowerCase().includes(q) ||
        char.buildLabel.toLowerCase().includes(q)
      );
    });
  }, [characters, filter, query]);

  const filterTabs: Array<{ id: FilterOption; label: string }> = [
    { id: "all", label: "הכל" },
    { id: "giant", label: "ענקיות 100 מ׳" },
    { id: "petite", label: "נמוכות 1.50 מ׳" },
    { id: "dominant", label: "דומיננטיות" },
    { id: "custom", label: "הדמויות שלי" },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 sm:pb-16 bg-white">
      {/* Editorial Intro */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-7 border-b border-neutral-100">
        <div className="max-w-2xl">
          <h1
            className="text-3xl sm:text-4xl font-bold font-display text-neutral-900 tracking-tight leading-tight"
            style={{ textWrap: "balance" }}
          >
            דמויות ריאליסטיות לשיחה אמיתית
          </h1>
          <p className="mt-2.5 text-[15px] text-neutral-600 leading-relaxed max-w-xl">
            בחר דמות ענקית ושרירית בגובה 100 מ׳ או דמות רכה ועדינה בגובה 1.50 מ׳, העלה תמונות ישירות בצ׳אט, וערוך כל תשובה שלה מתי שתרצה.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoSuggestions}
          className="self-start md:self-auto text-sm font-medium text-[#d6284f] hover:text-[#b81f42] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          גלה הצעות לשיחה
        </button>
      </section>

      {/* Toolbar: Segmented Filter + Search */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-6">
        <div
          className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg overflow-x-auto max-w-full"
          role="tablist"
          aria-label="סינון דמויות"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white text-neutral-900 shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חפש לפי שם, גובה או סגנון..."
            aria-label="חיפוש דמויות"
            className="w-full min-h-[42px] pr-9 pl-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
          />
        </div>
      </section>

      {/* Gallery Grid */}
      {filtered.length === 0 ? (
        <div className="py-20 text-center border border-dashed border-neutral-200 rounded-2xl bg-neutral-50/50">
          <p className="text-base font-medium text-neutral-800">
            {filter === "custom"
              ? "עדיין לא יצרת דמויות משלך."
              : "לא נמצאו דמויות התואמות לחיפוש."}
          </p>
          <p className="mt-1.5 text-sm text-neutral-500">
            {filter === "custom"
              ? "העלה תמונה מהגלריה כדי להוסיף את הדמות הראשונה שלך."
              : "נסה לשנות את הסינון או מילות החיפוש."}
          </p>
          <button
            type="button"
            onClick={filter === "custom" ? onOpenCreate : () => { setFilter("all"); setQuery(""); }}
            className="mt-5 min-h-[44px] px-5 rounded-lg bg-[#d6284f] hover:bg-[#b81f42] text-sm font-medium text-white transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            {filter === "custom" ? (
              <>
                <Plus className="w-4 h-4" />
                <span>צור דמות מתמונה</span>
              </>
            ) : (
              <span>הצג את כל הדמויות</span>
            )}
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {filtered.map((char) => {
            const msgCount = (threads[char.id] || []).length;
            return (
              <article
                key={char.id}
                className="group flex flex-col bg-white"
              >
                <div
                  onClick={() => onStartChat(char.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onStartChat(char.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="relative w-full aspect-[3/4] rounded-xl overflow-hidden bg-neutral-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d6284f]"
                >
                  <CharacterAvatar
                    src={char.imageUrl}
                    alt={`${char.name} — ${char.heightLabel}, ${char.buildLabel}`}
                    name={char.name}
                    className="w-full h-full"
                    imgClassName="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />

                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />

                  <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2 text-white">
                    <div>
                      <h2 className="text-xl font-bold font-display leading-none">
                        {char.name}, <span className="tabular-nums font-sans font-semibold text-base">{char.age}</span>
                      </h2>
                      <p className="mt-1.5 text-xs text-white/90">
                        {char.heightLabel} · {char.origin}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-black/45 backdrop-blur-xs px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{msgCount > 0 ? "המשך" : "שיחה"}</span>
                    </span>
                  </div>
                </div>

                {/* Unboxed Zero-Pill Metadata below portrait */}
                <div className="pt-3.5 flex flex-col flex-1 justify-between gap-2">
                  <div>
                    <p className="text-xs text-neutral-500 flex items-center gap-1.5 flex-wrap">
                      <span>{char.buildLabel}</span>
                      {char.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#d6284f] font-medium">דמות אישית</span>
                        </>
                      )}
                      {msgCount > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{msgCount} הודעות</span>
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-sm text-neutral-800 leading-snug line-clamp-2">
                      {char.tagline}
                    </p>
                  </div>

                  {char.isCustom && (
                    <div className="pt-2 flex items-center gap-4 border-t border-neutral-100 mt-1">
                      <button
                        type="button"
                        onClick={() => onEditCustom(char)}
                        className="text-xs font-medium text-neutral-600 hover:text-neutral-900 inline-flex items-center gap-1.5 py-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>ערוך פרופיל</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustom(char.id)}
                        className="text-xs font-medium text-neutral-500 hover:text-rose-700 inline-flex items-center gap-1.5 py-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>מחק</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {/* Clean Add-Your-Own Card */}
          <article className="flex flex-col">
            <button
              type="button"
              onClick={onOpenCreate}
              className="w-full aspect-[3/4] rounded-xl border border-dashed border-neutral-300 hover:border-[#d6284f] bg-neutral-50/60 hover:bg-rose-50/30 transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer group"
            >
              <div className="w-12 h-12 rounded-full bg-white border border-neutral-200 group-hover:border-[#d6284f] flex items-center justify-center transition-colors mb-4">
                <Plus className="w-6 h-6 text-neutral-700 group-hover:text-[#d6284f]" strokeWidth={1.75} />
              </div>
              <h3 className="text-lg font-bold font-display text-neutral-900">
                צור דמות חדשה
              </h3>
              <p className="mt-2 text-sm text-neutral-600 max-w-[220px] leading-relaxed">
                העלה תמונה אמיתית מהגלריה, בחר גובה 100 מ׳ או 1.50 מ׳ והתחל לדבר מיד.
              </p>
            </button>
          </article>
        </section>
      )}

      {/* Endless Roster Generator Section */}
      <section className="mt-12 pt-8 border-t border-neutral-100 flex flex-col items-center text-center gap-3">
        <p className="text-sm text-neutral-600 tabular-nums">
          {characters.length} דמויות זמינות כרגע · ניתן להוסיף עוד בלי הגבלה ולהחליף כל תמונה מהגלריה
        </p>

        <button
          type="button"
          onClick={() => onGenerateMore(filter)}
          disabled={isGeneratingMore}
          className="min-h-[46px] px-6 rounded-lg border border-neutral-900 bg-white hover:bg-neutral-900 hover:text-white disabled:opacity-60 disabled:pointer-events-none text-sm font-medium text-neutral-900 inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          {isGeneratingMore ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>יוצר דמויות חדשות...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-[#d6284f]" strokeWidth={1.75} />
              <span>טען עוד 6 דמויות חדשות</span>
            </>
          )}
        </button>

        {generateMoreError && (
          <p className="text-xs text-rose-700 font-medium mt-1" role="alert">
            {generateMoreError}
          </p>
        )}
      </section>
    </main>
  );
}
