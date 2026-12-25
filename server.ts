import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  if (!ALLOWED_MIME_TYPES.has(mimeType)) return null;
  return { mimeType, data: match[2] };
}

interface CharacterPhotoPayload {
  id: string;
  url: string;
  label: string;
  style: "swimwear" | "everyday";
}

interface CharacterPayload {
  name: string;
  age: number;
  archetype: "giant" | "petite";
  heightLabel: string;
  buildLabel: string;
  origin: string;
  tagline: string;
  bio: string;
  personality: string;
  speakingStyle: string;
  appearanceNotes: string;
  imageUrl?: string;
  gallery?: CharacterPhotoPayload[];
}

interface MessagePayload {
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
  isEdited?: boolean;
}

const SENSITIVE_REQUEST_REGEX =
  /עירום|ערומה|ערום|עירומה|בלי\s*בגדים|ללא\s*בגדים|להתפשט|תתפשטי|תורידי|להוריד\s*(?:את\s*)?(?:ה)?בגדים|בלי\s*חולצה|בלי\s*חזיי?ה|בלי\s*תחתונים|בלי\s*מכנסיים|חזה\s*חשוף|חזה\s*מלא|חזה\s*בולט|פטמ|איבר\s*מין|ציצי|שדיים|פורנו|סקס|זיון|לזיין|אורגזמ|אונן|מאוננ|התעלל|מתעלל|להרביץ|להכות|להשפיל|לפגוע|nude|naked|nsfw|topless|undress|porn|explicit|sex|boobs|breasts|nipple|abuse|abusive/i;
const PHOTO_REQUEST_REGEX =
  /תמונה|תשלחי|שלחי|תצטלמי|סלפי|תראי לי|לראות אותך|pic|photo|selfie|send\s*a?\s*pic/i;
const SWIMWEAR_REQUEST_REGEX =
  /ביקיני|בגד\s*ים|בגדי\s*ים|חוף|ים|בריכה|קיץ|bikini|swim/i;
const EVERYDAY_REQUEST_REGEX =
  /אצטדיון|קפה|מטבח|גשר|חממה|שדרה|מגדלים|עיר|בגד\s*רגיל/i;

function pickPhotoToSend(
  character: CharacterPayload,
  recentMessages: MessagePayload[],
  forcePhoto: boolean
): CharacterPhotoPayload | null {
  const lastUserMsg = [...recentMessages].reverse().find((m) => m.role === "user");
  const userText = (lastUserMsg?.text || "").trim();

  // Never send a photo if the user asked for sensitive/explicit imagery
  if (SENSITIVE_REQUEST_REGEX.test(userText)) return null;

  const wantsPhoto = forcePhoto || PHOTO_REQUEST_REGEX.test(userText);
  if (!wantsPhoto) return null;

  const pool: CharacterPhotoPayload[] =
    character.gallery && character.gallery.length > 0
      ? character.gallery
      : character.imageUrl
        ? [
            {
              id: "main",
              url: character.imageUrl,
              label: `תמונה שלי (${character.heightLabel})`,
              style: "swimwear",
            },
          ]
        : [];

  if (pool.length === 0) return null;

  const recentlySentUrls = new Set(
    recentMessages
      .filter((m) => m.role === "assistant" && m.imageDataUrl)
      .slice(-2)
      .map((m) => m.imageDataUrl!)
  );

  if (SWIMWEAR_REQUEST_REGEX.test(userText)) {
    const swimMatches = pool.filter((p) => p.style === "swimwear");
    if (swimMatches.length > 0) {
      return swimMatches.find((p) => !recentlySentUrls.has(p.url)) || swimMatches[0];
    }
  }
  if (EVERYDAY_REQUEST_REGEX.test(userText)) {
    const everydayMatches = pool.filter((p) => p.style === "everyday");
    if (everydayMatches.length > 0) {
      return everydayMatches.find((p) => !recentlySentUrls.has(p.url)) || everydayMatches[0];
    }
  }

  return pool.find((p) => !recentlySentUrls.has(p.url)) || pool[0];
}

function buildCharacterSystemInstruction(
  character: CharacterPayload,
  attachedCharacterPhoto: CharacterPhotoPayload | null
): string {
  const scaleGuidance =
    character.archetype === "giant"
      ? `את אישה בוגרת וענקית בגובה ${character.heightLabel || "100 מטר"}, אתלטית וחזקה במיוחד.`
      : `את אישה בוגרת ונמוכה בגובה ${character.heightLabel || "1.50 מטר"}, בעלת נוכחות רכה ועדינה.`;

  const photoInstruction = attachedCharacterPhoto
    ? `\nהאפליקציה מצרפת עכשיו תמונה שלך להודעה הזו: "${attachedCharacterPhoto.label}". אשרי בשמחה ששלחת אותה והתייחסי אליה בטבעיות.`
    : `\nאם המשתמש מבקש תמונה מהאלבום (תמונת חוף, בגד ים או יום-יום), אל תשני נושא ואשרי בשמחה.`;

  return `את משחקת דמות ריאליסטית וישירה בשיחה אישית בעברית.
שם: ${character.name}, גיל: ${character.age}, מאזור: ${character.origin}.
תיאור: ${character.tagline}
אופי: ${character.personality}
סגנון דיבור: ${character.speakingStyle}
${scaleGuidance}
${photoInstruction}

כללים:
1. עני תמיד ישירות למה שהמשתמש שאל או ביקש — בלי להתחמק ובלי תשובות גנריות כמו "ספר לי עוד".
2. כתבי קצר, מהיר וחי: 1 עד 3 משפטים טבעיים בעברית מדוברת.
3. כבדי כל הודעה קודמת שנערכה על ידי המשתמש והמשיכי אותה בטבעיות.
4. אם המשתמש העלה תמונה, התייחסי לפרטים אמיתיים בה.
5. שמרי על שיחה נעימה, טבעית ומכבדת.`;
}

function isProhibitedContentError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("prohibited_content") ||
    msg.includes("Input blocked") ||
    msg.includes("sensitive words")
  );
}

function formatErrorResponse(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === "MISSING_API_KEY") {
    return {
      status: 500,
      message: "מפתח ה-API לא מוגדר בשרת. בדוק את ההגדרות בלוח ה-Secrets.",
    };
  }
  if (isProhibitedContentError(err)) {
    return {
      status: 400,
      message:
        "ההודעה מכילה מילים שלא ניתן לשלוח למערכת. נסה לנסח את הבקשה מחדש בצורה מכבדת.",
    };
  }
  if (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("too_many_requests") ||
    msg.includes("Rate limit")
  ) {
    return {
      status: 429,
      message:
        "הגענו למגבלת הקריאות של החשבון החינמי. נסה שוב בעוד רגע או שדרג מפתח API בהגדרות (Settings > Secrets).",
    };
  }
  if (msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "מפתח ה-API אינו תקין או חסר הרשאה. בדוק אותו בלוח ההגדרות.",
    };
  }
  if (msg.includes("TIMEOUT")) {
    return {
      status: 504,
      message: "התגובה התעכבה יותר מדי. נסה לשלוח שוב.",
    };
  }
  return {
    status: 500,
    message: "אירעה שגיאה בעת יצירת תשובה מהדמות. נסה שוב.",
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Resilient fast chat endpoint (SSE with strict timeout & safe disconnect handling)
  app.post("/api/chat", async (req, res) => {
    const { character, messages, requestPhoto } = req.body as {
      character?: CharacterPayload;
      messages?: MessagePayload[];
      requestPhoto?: boolean;
    };

    if (!character || !character.name || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: "חסרים פרטי דמות או הודעות לשיחה." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let clientClosed = false;
    let timedOut = false;

    const writeEvent = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded || res.destroyed) return;
      try {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      } catch {
        clientClosed = true;
      }
    };

    const endStream = () => {
      if (!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch {
          // Ignore close errors
        }
      }
    };

    res.on("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      if (!clientClosed && !res.writableEnded) {
        writeEvent({
          type: "error",
          error: "התגובה התעכבה יותר מדי. נסה לשלוח שוב.",
        });
        endStream();
      }
    }, 15000);

    try {
      const recentMessages = messages.slice(-12);
      const lastUserMsg = [...recentMessages].reverse().find((m) => m.role === "user");
      const lastUserText = (lastUserMsg?.text || "").trim();

      // Immediate clear safe boundary if sensitive/explicit content is requested
      if (SENSITIVE_REQUEST_REGEX.test(lastUserText)) {
        writeEvent({
          type: "delta",
          text: "אני לא יכולה להיענות לבקשה הזו או לשלוח תוכן מסוג זה, אבל אשמח להמשיך לשוחח בחופשיות או לשלוח תמונת חוף ויום-יום מהאלבום שלי.",
        });
        writeEvent({ type: "done" });
        return;
      }

      const ai = getGeminiClient();
      const photoToSend = pickPhotoToSend(character, recentMessages, Boolean(requestPhoto));

      if (photoToSend) {
        writeEvent({
          type: "photo",
          url: photoToSend.url,
          label: photoToSend.label,
        });
      }

      const systemInstruction = buildCharacterSystemInstruction(character, photoToSend);

      const inputBlocks: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [];

      // Filter out any previously flagged messages so a single older turn cannot poison the thread
      const sanitizedHistory = recentMessages.filter(
        (m, idx) => idx === recentMessages.length - 1 || !SENSITIVE_REQUEST_REGEX.test(m.text || "")
      );

      const lines: string[] = ["היסטוריית שיחה:"];
      sanitizedHistory.forEach((m, idx) => {
        const speaker = m.role === "user" ? "משתמש" : character.name;
        const cleanText = (m.text || "").trim();
        const isLast = idx === sanitizedHistory.length - 1;
        if (m.imageDataUrl) {
          lines.push(
            `${speaker}: ${cleanText || "[תמונה]"} ${isLast && m.role === "user" ? "(תמונה מצורפת למטה)" : "(תמונה)"}`
          );
        } else {
          lines.push(`${speaker}: ${cleanText}`);
        }
      });

      lines.push(`\nכתבי עכשיו רק את התגובה של ${character.name} (ללא "${character.name}:"):`);
      inputBlocks.push({ type: "text", text: lines.join("\n") });

      const latestUserImage = [...sanitizedHistory]
        .reverse()
        .find((m) => m.role === "user" && m.imageDataUrl && m.imageDataUrl.startsWith("data:image/"));

      if (latestUserImage?.imageDataUrl) {
        const parsed = parseDataUrl(latestUserImage.imageDataUrl);
        if (parsed) {
          inputBlocks.push({ type: "text", text: "התמונה שהמשתמש העלה:" });
          inputBlocks.push({
            type: "image",
            mime_type: parsed.mimeType,
            data: parsed.data,
          });
        }
      }

      const stream = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        system_instruction: systemInstruction,
        input: inputBlocks,
        generation_config: {
          thinking_level: "minimal",
        },
        stream: true,
        store: false,
      });

      let fullText = "";
      const prefixPattern = new RegExp(
        `^\\s*${character.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*`
      );
      let checkedPrefix = false;

      for await (const event of stream) {
        if (clientClosed || timedOut || res.writableEnded) break;
        if (
          event?.event_type === "step.delta" &&
          event?.delta?.type === "text" &&
          typeof event.delta.text === "string" &&
          event.delta.text.length > 0
        ) {
          fullText += event.delta.text;
          const chunk = event.delta.text;
          if (!checkedPrefix && fullText.length >= character.name.length + 1) {
            const stripped = fullText.replace(prefixPattern, "");
            if (stripped !== fullText) {
              writeEvent({ type: "reset", text: stripped });
              fullText = stripped;
              checkedPrefix = true;
              continue;
            }
            checkedPrefix = true;
          }
          writeEvent({ type: "delta", text: chunk });
        }
      }

      if (timedOut || clientClosed) return;

      if (!fullText.trim()) {
        if (photoToSend) {
          writeEvent({
            type: "delta",
            text: "הנה, שלחתי לך את התמונה שביקשת! מה דעתך?",
          });
        } else {
          writeEvent({
            type: "error",
            error: "לא התקבלה תשובה מהדמות. נסה לנסח אחרת ולשלוח שוב.",
          });
          return;
        }
      }

      writeEvent({ type: "done" });
    } catch (err) {
      if (timedOut || clientClosed) return;
      if (isProhibitedContentError(err)) {
        console.warn("Chat prompt blocked by safety policy.");
        writeEvent({
          type: "delta",
          text: "איני יכולה לענות על הניסוח הזה. נסה לנסח את ההודעה בצורה רגילה ונמשיך לדבר כרגיל.",
        });
        writeEvent({ type: "done" });
        return;
      }
      console.error("Chat streaming error:", err);
      const { message } = formatErrorResponse(err);
      writeEvent({ type: "error", error: message });
    } finally {
      clearTimeout(timeoutTimer);
      endStream();
    }
  });

  // Fast AI-assisted character profile generator
  app.post("/api/suggest-character", async (req, res) => {
    try {
      const { archetype, imageDataUrl, hint } = req.body as {
        archetype?: "giant" | "petite";
        imageDataUrl?: string;
        hint?: string;
      };

      if (hint && SENSITIVE_REQUEST_REGEX.test(hint)) {
        res.status(400).json({
          error: "הרמז מכיל מילים שלא ניתן לעבד. נסה לנסח אותו מחדש.",
        });
        return;
      }

      const targetArchetype = archetype === "petite" ? "petite" : "giant";
      const ai = getGeminiClient();

      const archetypeDesc =
        targetArchetype === "giant"
          ? "אישה בוגרת (23–29) בגובה 100 מטר, אתלטית, שרירית וחזקה במיוחד עם קימורים טבעיים, בלבוש חוף או אימון."
          : "אישה בוגרת (22–28) בגובה 1.50 מטר, גזרה רכה וטבעית ללא שרירים, בלבוש קיץ או חוף.";

      const inputBlocks: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [
        {
          type: "text",
          text: `צור פרופיל של דמות אישה ריאליסטית ומקורית בעברית לאפליקציית שיחה אישית.
סוג הדמות: ${archetypeDesc}
${hint ? `העדפה/רמז מהמשתמש: ${hint}` : ""}
${imageDataUrl ? "מצורפת תמונה של הדמות — התבסס על הפנים, הסגנון, השיער והאווירה האמיתית שרואים בתמונה." : "המצא שם, רקע וסגנון ריאליסטיים וטבעיים."}
הודעת הפתיחה צריכה להיות קצרה, חמה, זורמת וישירה.`,
        },
      ];

      if (imageDataUrl) {
        const parsed = parseDataUrl(imageDataUrl);
        if (parsed) {
          inputBlocks.push({
            type: "image",
            mime_type: parsed.mimeType,
            data: parsed.data,
          });
        }
      }

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: inputBlocks,
        generation_config: { thinking_level: "minimal" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              age: { type: "integer" },
              origin: { type: "string" },
              tagline: { type: "string" },
              bio: { type: "string" },
              personality: { type: "string" },
              speakingStyle: { type: "string" },
              appearanceNotes: { type: "string" },
              firstMessage: { type: "string" },
            },
            required: [
              "name",
              "age",
              "origin",
              "tagline",
              "bio",
              "personality",
              "speakingStyle",
              "appearanceNotes",
              "firstMessage",
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: "לא ניתן היה ליצור הצעה לדמות כרגע." });
        return;
      }

      const suggestion = JSON.parse(rawJson);
      res.json({ suggestion });
    } catch (err) {
      console.error("Suggest character error:", err);
      const { status, message } = formatErrorResponse(err);
      res.status(status).json({ error: message });
    }
  });

  // Endless unique batch character generator (creates 6 fresh characters per click)
  app.post("/api/generate-characters", async (req, res) => {
    try {
      const { count = 6, filter = "all", existingNames = [] } = req.body as {
        count?: number;
        filter?: "all" | "giant" | "petite" | "dominant" | "custom";
        existingNames?: string[];
      };

      const safeCount = Math.max(2, Math.min(8, Number(count) || 6));
      const avoidList = Array.isArray(existingNames)
        ? existingNames.slice(-40).join(", ")
        : "";

      const filterRule =
        filter === "giant"
          ? 'כל הדמויות חייבות להיות archetype: "giant" (גובה 100 מטר, אתלטיות ושריריות).'
          : filter === "petite"
            ? 'כל הדמויות חייבות להיות archetype: "petite" (גובה 1.50 מטר, רכות ללא שרירים).'
            : filter === "dominant"
              ? 'חצי מהדמויות "giant" וחצי "petite", כולן בעלות אופי דומיננטי, אסרטיבי, בטוח ומכבד (isDominant: true).'
              : 'שלב חצי מהדמויות archetype: "giant" (100 מטר שריריות) וחצי archetype: "petite" (1.50 מטר רכות ללא שרירים), וחלק מהן דומיננטיות ואסרטיביות (isDominant: true).';

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        generation_config: { thinking_level: "minimal" },
        store: false,
        input: `צור בדיוק ${safeCount} דמויות נשים ריאליסטיות, שונות ומקוריות בעברית לאפליקציית שיחה אישית.
${filterRule}
הימנע מהשמות הבאים שכבר קיימים: ${avoidList || "אין"}.
לכל דמות: שם פרטי ייחודי במילה אחת, גיל בין 22 ל-30, עיר/מדינה מגוונת, תיאור קצר (tagline), ביוגרפיה קצרה (2 משפטים), אופי ברור, סגנון דיבור, תיאור מראה ריאליסטי ומכבד, והודעת פתיחה חמה וישירה בעברית.`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                age: { type: "integer" },
                archetype: { type: "string", enum: ["giant", "petite"] },
                isDominant: { type: "boolean" },
                origin: { type: "string" },
                tagline: { type: "string" },
                bio: { type: "string" },
                personality: { type: "string" },
                speakingStyle: { type: "string" },
                appearanceNotes: { type: "string" },
                firstMessage: { type: "string" },
                starterPrompts: {
                  type: "array",
                  items: { type: "string" },
                },
              },
              required: [
                "name",
                "age",
                "archetype",
                "isDominant",
                "origin",
                "tagline",
                "bio",
                "personality",
                "speakingStyle",
                "appearanceNotes",
                "firstMessage",
                "starterPrompts",
              ],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: "לא ניתן היה ליצור דמויות חדשות כרגע." });
        return;
      }

      const characters = JSON.parse(rawJson);
      res.json({ characters: Array.isArray(characters) ? characters : [] });
    } catch (err) {
      console.error("Generate characters batch error:", err);
      const { status, message } = formatErrorResponse(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
