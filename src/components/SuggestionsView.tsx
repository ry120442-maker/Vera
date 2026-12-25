import { useState } from "react";
import { ArrowLeft, Loader2, Shuffle, Wand2 } from "lucide-react";
import type { Archetype, Character, SuggestedCharacterDraft, SuggestedScenario } from "../types";
import { CharacterAvatar } from "./CharacterAvatar";

interface SuggestionsViewProps {
  characters: Character[];
  scenarios: SuggestedScenario[];
  onLaunchScenario: (characterId: string, prompt: string) => void;
  onStartChat: (characterId: string) => void;
  onUseDraft: (draft: SuggestedCharacterDraft) => void;
}

export function SuggestionsView({
  characters,
  scenarios,
  onLaunchScenario,
  onStartChat,
  onUseDraft,
}: SuggestionsViewProps) {
  const [archetype, setArchetype] = useState<Archetype>("giant");
  const [hint, setHint] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedDraft, setGeneratedDraft] = useState<SuggestedCharacterDraft | null>(null);
  const [error, setError] = useState("");

  async function handleGenerateIdea(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setIsGenerating(true);
    try {
      const res = await fetch("/api/suggest-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          archetype,
          hint: hint.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "שגיאה ביצירת הצעה לדמות.");
      }
      if (data.suggestion) {
        setGeneratedDraft({
          ...data.suggestion,
          archetype,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "לא ניתן ליצור הצעה כרגע.");
    } finally {
      setIsGenerating(false);
    }
  }

  function handleRandomCharacter() {
    if (characters.length === 0) return;
    const pick = characters[Math.floor(Math.random() * characters.length)];
    onStartChat(pick.id);
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 sm:pb-16 bg-white space-y-12">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-7 border-b border-neutral-100">
        <div className="max-w-2xl">
          <h1
            className="text-3xl sm:text-4xl font-bold font-display text-neutral-900 tracking-tight"
            style={{ textWrap: "balance" }}
          >
            הצעות לדמויות ולשיחות חדשות
          </h1>
          <p className="mt-2.5 text-[15px] text-neutral-600 leading-relaxed">
            בחר רעיון מוכן לפתיחת שיחה חיה, או צור פרופיל חדש לגמרי שתוכל להוסיף לו תמונה משלך מהגלריה.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRandomCharacter}
          className="self-start md:self-auto min-h-[44px] px-5 rounded-lg border border-neutral-200 hover:border-neutral-900 bg-white text-sm font-medium text-neutral-900 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Shuffle className="w-4 h-4" />
          <span>הפתע אותי בשיחה</span>
        </button>
      </section>

      {/* AI Idea Generator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-xl font-bold font-display text-neutral-900">
            רעיון לדמות חדשה
          </h2>
          <p className="text-sm text-neutral-600 leading-relaxed">
            בחר את הגובה והמבנה שבא לך, הוסף מילת כיוון קצרה אם תרצה, וקבל הצעה מלאה לשם, אופי והודעת פתיחה אמיתית.
          </p>

          <form onSubmit={handleGenerateIdea} className="space-y-4 pt-2">
            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg">
              <button
                type="button"
                onClick={() => setArchetype("giant")}
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-all cursor-pointer ${
                  archetype === "giant"
                    ? "bg-white text-neutral-900 shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                ענקית 100 מ׳
              </button>
              <button
                type="button"
                onClick={() => setArchetype("petite")}
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-all cursor-pointer ${
                  archetype === "petite"
                    ? "bg-white text-neutral-900 shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                נמוכה 1.50 מ׳
              </button>
            </div>

            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="למשל: מאמנת שחייה מאיטליה / צלמת מתל אביב"
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
            />

            <button
              type="submit"
              disabled={isGenerating}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-lg bg-[#d6284f] hover:bg-[#b81f42] text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              <span>{isGenerating ? "ממציא דמות..." : "הצע דמות חדשה"}</span>
            </button>

            {error && (
              <p className="text-xs font-medium text-rose-700">{error}</p>
            )}
          </form>
        </div>

        <div className="lg:col-span-7">
          {generatedDraft ? (
            <div className="p-6 rounded-2xl border border-neutral-200 bg-neutral-50/40 space-y-4 animate-fade-in">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-neutral-200/70">
                <h3 className="text-2xl font-bold font-display text-neutral-900">
                  {generatedDraft.name}, <span className="font-sans text-lg font-semibold tabular-nums">{generatedDraft.age}</span>
                </h3>
                <span className="text-xs text-neutral-500">
                  {generatedDraft.archetype === "giant" ? "100 מ׳ · שרירית וחזקה" : "1.50 מ׳ · רכה וללא שרירים"} · {generatedDraft.origin}
                </span>
              </div>

              <p className="text-sm font-medium text-neutral-900">
                {generatedDraft.tagline}
              </p>
              <p className="text-sm text-neutral-700 leading-relaxed">
                {generatedDraft.bio}
              </p>
              <div className="text-xs text-neutral-600 space-y-1">
                <p>
                  <strong className="font-semibold text-neutral-800">אופי:</strong> {generatedDraft.personality}
                </p>
                <p>
                  <strong className="font-semibold text-neutral-800">מראה:</strong> {generatedDraft.appearanceNotes}
                </p>
              </div>
              <div className="pt-3 border-t border-neutral-200/70">
                <p className="text-xs text-neutral-500 mb-1">הודעת פתיחה מוצעת</p>
                <p className="text-sm text-neutral-900 italic">
                  ״{generatedDraft.firstMessage}״
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onUseDraft(generatedDraft)}
                  className="min-h-[44px] px-5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-sm font-medium text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>המשך והוסף תמונה מהגלריה</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="p-8 sm:p-10 rounded-2xl border border-dashed border-neutral-200 bg-neutral-50/40 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-700">
                ההצעה שתיווצר תופיע כאן
              </p>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto leading-relaxed">
                תוכל לשלוח אותה ישירות למסך יצירת הדמות, לצרף תמונה מהגלריה ולהתחיל לדבר איתה תוך שניות.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Curated Conversation Scenarios */}
      <section className="pt-8 border-t border-neutral-100 space-y-6">
        <h2 className="text-xl font-bold font-display text-neutral-900">
          תרחישים מומלצים להתחיל מהם
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {scenarios.map((scenario) => {
            const char = characters.find((c) => c.id === scenario.characterId);
            if (!char) return null;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => onLaunchScenario(char.id, scenario.prompt)}
                className="group text-right p-5 rounded-xl border border-neutral-200 hover:border-neutral-900 bg-white transition-colors flex flex-col gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <CharacterAvatar
                    src={char.imageUrl}
                    alt={char.name}
                    name={char.name}
                    className="w-12 h-12 rounded-full shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-neutral-900 truncate">
                      {char.name}, <span className="tabular-nums font-normal">{char.age}</span>
                    </div>
                    <div className="text-xs text-neutral-500 truncate">
                      {char.heightLabel} · {char.origin}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 flex-1">
                  <h3 className="text-base font-bold font-display text-neutral-900">
                    {scenario.title}
                  </h3>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {scenario.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-neutral-100 w-full flex items-center justify-between text-xs font-medium text-[#d6284f]">
                  <span>פתח שיחה עם התרחיש</span>
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
