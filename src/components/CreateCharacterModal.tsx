import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Wand2, X } from "lucide-react";
import type { Archetype, Character, SuggestedCharacterDraft } from "../types";
import { compressImageFile } from "../lib/imageUtils";

interface CreateCharacterModalProps {
  isOpen: boolean;
  editingCharacter?: Character | null;
  initialDraft?: SuggestedCharacterDraft | null;
  onClose: () => void;
  onSave: (character: Character) => void;
}

export function CreateCharacterModal({
  isOpen,
  editingCharacter,
  initialDraft,
  onClose,
  onSave,
}: CreateCharacterModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [archetype, setArchetype] = useState<Archetype>("giant");
  const [imageUrl, setImageUrl] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("25");
  const [origin, setOrigin] = useState("");
  const [tagline, setTagline] = useState("");
  const [bio, setBio] = useState("");
  const [personality, setPersonality] = useState("");
  const [speakingStyle, setSpeakingStyle] = useState("");
  const [appearanceNotes, setAppearanceNotes] = useState("");
  const [firstMessage, setFirstMessage] = useState("");

  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    if (editingCharacter) {
      setArchetype(editingCharacter.archetype);
      setImageUrl(editingCharacter.imageUrl);
      setName(editingCharacter.name);
      setAge(String(editingCharacter.age));
      setOrigin(editingCharacter.origin);
      setTagline(editingCharacter.tagline);
      setBio(editingCharacter.bio);
      setPersonality(editingCharacter.personality);
      setSpeakingStyle(editingCharacter.speakingStyle);
      setAppearanceNotes(editingCharacter.appearanceNotes);
      setFirstMessage(editingCharacter.firstMessage);
    } else if (initialDraft) {
      setArchetype(initialDraft.archetype);
      setImageUrl("");
      setName(initialDraft.name);
      setAge(String(initialDraft.age));
      setOrigin(initialDraft.origin);
      setTagline(initialDraft.tagline);
      setBio(initialDraft.bio);
      setPersonality(initialDraft.personality);
      setSpeakingStyle(initialDraft.speakingStyle);
      setAppearanceNotes(initialDraft.appearanceNotes);
      setFirstMessage(initialDraft.firstMessage);
    } else {
      setArchetype("giant");
      setImageUrl("");
      setName("");
      setAge("25");
      setOrigin("");
      setTagline("");
      setBio("");
      setPersonality("");
      setSpeakingStyle("");
      setAppearanceNotes("");
      setFirstMessage("");
    }
  }, [isOpen, editingCharacter, initialDraft]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setIsProcessingImage(true);
    try {
      const dataUrl = await compressImageFile(file, 960, 0.84);
      setImageUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה בטעינת התמונה.");
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSuggestProfile() {
    setError("");
    setIsSuggesting(true);
    try {
      const res = await fetch("/api/suggest-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          archetype,
          imageDataUrl: imageUrl || undefined,
          hint: name ? `שם מועדף: ${name}` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "שגיאה ביצירת הצעה לדמות.");
      }
      const s = data.suggestion;
      if (s) {
        if (!name.trim() && s.name) setName(s.name);
        if (s.age) setAge(String(Math.max(18, Math.min(45, Number(s.age) || 25))));
        if (s.origin) setOrigin(s.origin);
        if (s.tagline) setTagline(s.tagline);
        if (s.bio) setBio(s.bio);
        if (s.personality) setPersonality(s.personality);
        if (s.speakingStyle) setSpeakingStyle(s.speakingStyle);
        if (s.appearanceNotes) setAppearanceNotes(s.appearanceNotes);
        if (s.firstMessage) setFirstMessage(s.firstMessage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "לא הצלחתי ליצור הצעה כרגע.");
    } finally {
      setIsSuggesting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("אנא הזן שם לדמות.");
      return;
    }
    if (!imageUrl) {
      setError("אנא העלה תמונה מהגלריה עבור הדמות החדשה.");
      return;
    }

    const parsedAge = Math.max(18, Math.min(99, parseInt(age, 10) || 25));
    const isGiant = archetype === "giant";

    const character: Character = {
      id: editingCharacter?.id || `custom-${Date.now()}`,
      name: trimmedName,
      age: parsedAge,
      archetype,
      heightLabel: isGiant ? "100 מ׳" : "1.50 מ׳",
      buildLabel: isGiant ? "אתלטית ושרירית במיוחד" : "רכה וטבעית ללא שרירים",
      origin: origin.trim() || (isGiant ? "עיר החוף" : "תל אביב"),
      tagline:
        tagline.trim() ||
        (isGiant
          ? "דמות ענקית, חזקה ומלאת ביטחון"
          : "דמות קטנטונת, רכה וחמה"),
      bio:
        bio.trim() ||
        (isGiant
          ? `${trimmedName} היא אישה מרשימה בגובה 100 מטר עם כוח פיזי עצום, מבנה גוף אתלטי שרירי במיוחד ונוכחות שאי אפשר לפספס.`
          : `${trimmedName} היא אישה בגובה 1.50 מטר עם נוכחות חמה, מבנה גוף רך ועדין ללא שרירים ושיחה נעימה וקרובה.`),
      personality: personality.trim() || "טבעית, ישירה, חמה ומלאת אופי.",
      speakingStyle: speakingStyle.trim() || "עברית מדוברת, חיה וזורמת עם הומור עדין.",
      appearanceNotes:
        appearanceNotes.trim() ||
        (isGiant
          ? "גובה 100 מטר, מבנה שרירי וחזק במיוחד עם קימורים נשיים בולטים וחזה מלא."
          : "גובה 1.50 מטר, מבנה רך ועגול עם חזה מלא וללא שרירים כלל."),
      firstMessage:
        firstMessage.trim() ||
        (isGiant
          ? `היי! איזה כיף שפנית אליי. תרים את הראש רגע ותגיד לי — מה הדבר הראשון ששמת לב אליו כשראית אותי?`
          : `היי! ממש שמחה שכתבת לי. בדיוק התיישבתי עם קפה ואני סקרנית — מה בא לך שנעשה היום?`),
      starterPrompts: editingCharacter?.starterPrompts || [
        isGiant
          ? "איך זה להסתכל על כל העיר מלמעלה?"
          : "איך נראה הבוקר המושלם שלך?",
        "ספרי לי משהו מפתיע שלא הרבה יודעים עלייך",
        "מה הדבר שהכי מושך את תשומת הלב שלך בשיחה?",
      ],
      imageUrl,
      isCustom: true,
      createdAt: editingCharacter?.createdAt || Date.now(),
    };

    onSave(character);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={editingCharacter ? "עריכת דמות" : "יצירת דמות חדשה"}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl bg-white sm:rounded-2xl overflow-y-auto border border-neutral-200 animate-fade-in flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 sm:px-7 py-4 bg-white border-b border-neutral-100">
          <div>
            <h2 className="text-xl font-bold font-display text-neutral-900">
              {editingCharacter ? "עריכת דמות" : "יצירת דמות חדשה"}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              העלה תמונה אמיתית מהגלריה והגדר גובה, מראה ואופי
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="סגור"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-start">
            {/* Image Picker Column */}
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
                aria-label="העלאת תמונה מהגלריה"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="group relative w-full aspect-[3/4] rounded-xl overflow-hidden border border-dashed border-neutral-300 hover:border-neutral-900 bg-neutral-50 flex flex-col items-center justify-center transition-colors cursor-pointer"
              >
                {isProcessingImage ? (
                  <Loader2 className="w-6 h-6 text-neutral-500 animate-spin" />
                ) : imageUrl ? (
                  <>
                    <img
                      src={imageUrl}
                      alt="תצוגה מקדימה של הדמות"
                      className="w-full h-full object-cover object-top"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 text-center">
                      <span className="text-xs font-medium text-white">
                        החלף תמונה מהגלריה
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="px-4 text-center space-y-2">
                    <ImagePlus className="w-8 h-8 text-neutral-400 mx-auto" strokeWidth={1.5} />
                    <div className="text-sm font-medium text-neutral-800">
                      בחר תמונה מהגלריה
                    </div>
                    <div className="text-xs text-neutral-500">
                      JPG, PNG או WebP
                    </div>
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={handleSuggestProfile}
                disabled={isSuggesting}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-900 flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isSuggesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wand2 className="w-4 h-4 text-[#d6284f]" />
                )}
                <span className="whitespace-nowrap">
                  {imageUrl ? "הצע פרופיל מתמונה" : "הצע פרופיל אוטומטי"}
                </span>
              </button>
            </div>

            {/* Fields Column */}
            <div className="space-y-4">
              {/* Archetype Selector */}
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-2">
                  סגנון וגובה הדמות
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setArchetype("giant")}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-lg border text-right transition-colors cursor-pointer ${
                      archetype === "giant"
                        ? "border-[#d6284f] bg-rose-50/60 text-neutral-900"
                        : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <div className="text-sm font-semibold">ענקית · 100 מ׳</div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      חזקה ושרירית מאוד
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setArchetype("petite")}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-lg border text-right transition-colors cursor-pointer ${
                      archetype === "petite"
                        ? "border-[#d6284f] bg-rose-50/60 text-neutral-900"
                        : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <div className="text-sm font-semibold">נמוכה · 1.50 מ׳</div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      רכה וללא שרירים כלל
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_92px_1fr] gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    שם הדמות
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="למשל: ליאור"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    גיל (18+)
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    עיר / רקע
                  </label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="למשל: תל אביב"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  משפט היכרות קצר
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="מופיע בכרטיס הדמות בגלריה"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  אופי וסגנון דיבור
                </label>
                <textarea
                  rows={2}
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  placeholder="למשל: בטוחה בעצמה, מצחיקה, ישירה, חמה ועונה בפירוט..."
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  תיאור מראה ופרטים נוספים
                </label>
                <textarea
                  rows={2}
                  value={appearanceNotes}
                  onChange={(e) => setAppearanceNotes(e.target.value)}
                  placeholder={
                    archetype === "giant"
                      ? "גובה 100 מטר, מבנה שרירי וחזק מאוד, קימורים נשיים בולטים..."
                      : "גובה 1.50 מטר, מבנה רך ועדין ללא שרירים, קימורים טבעיים..."
                  }
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  הודעת פתיחה בצ׳אט
                </label>
                <textarea
                  rows={2}
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                  placeholder="מה היא תגיד לך בהודעה הראשונה?"
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-200 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900 resize-none"
                />
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-lg border border-neutral-200 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 rounded-lg bg-[#d6284f] hover:bg-[#b81f42] text-sm font-medium text-white transition-colors cursor-pointer"
            >
              {editingCharacter ? "שמור שינויים" : "צור דמות והתחל שיחה"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
