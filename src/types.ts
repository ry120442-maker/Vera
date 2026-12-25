export type Archetype = "giant" | "petite";

export type ViewTab = "discover" | "chats" | "suggestions";

export interface CharacterPhoto {
  id: string;
  url: string;
  label: string;
  style: "swimwear" | "everyday";
}

export interface Character {
  id: string;
  name: string;
  age: number;
  archetype: Archetype;
  heightLabel: string;
  buildLabel: string;
  origin: string;
  tagline: string;
  bio: string;
  personality: string;
  speakingStyle: string;
  appearanceNotes: string;
  firstMessage: string;
  starterPrompts: string[];
  imageUrl: string;
  gallery?: CharacterPhoto[];
  isDominant?: boolean;
  isCustom?: boolean;
  createdAt?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
  createdAt: number;
  isEdited?: boolean;
}

export interface SuggestedScenario {
  id: string;
  characterId: string;
  title: string;
  description: string;
  prompt: string;
}

export interface SuggestedCharacterDraft {
  name: string;
  age: number;
  origin: string;
  tagline: string;
  bio: string;
  personality: string;
  speakingStyle: string;
  appearanceNotes: string;
  firstMessage: string;
  archetype: Archetype;
}
