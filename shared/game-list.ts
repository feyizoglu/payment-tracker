import type { Translations } from "./i18n";

// The games in the order both apps list them. `id` is the last part of the route.
export type GameId = "imposter" | "word" | "wolf" | "potato" | "who" | "scale" | "clue" | "secret" | "plane" | "tower" | "bills";
type TextKey = keyof Translations;

export interface GameTile {
  id: GameId;
  title: TextKey;
  tagline: TextKey;
  tag: TextKey; // how many play, or for a game played alone what it takes
  // Tile and icon colours. The title and tagline use the theme's grays.
  light: { tile: string; ink: string };
  dark: { tile: string; ink: string };
}

const PURPLE = { light: { tile: "#F3E8FF", ink: "#6B21A8" }, dark: { tile: "#3B0764", ink: "#D8B4FE" } };
const BLUE = { light: { tile: "#DBEAFE", ink: "#1E40AF" }, dark: { tile: "#172554", ink: "#93C5FD" } };
const INDIGO = { light: { tile: "#E0E7FF", ink: "#3730A3" }, dark: { tile: "#1E1B4B", ink: "#A5B4FC" } };
const ORANGE = { light: { tile: "#FFEDD5", ink: "#9A3412" }, dark: { tile: "#431407", ink: "#FDBA74" } };
const EMERALD = { light: { tile: "#D1FAE5", ink: "#065F46" }, dark: { tile: "#022C22", ink: "#6EE7B7" } };
const TEAL = { light: { tile: "#CCFBF1", ink: "#115E59" }, dark: { tile: "#042F2E", ink: "#5EEAD4" } };
const ROSE = { light: { tile: "#FFE4E6", ink: "#9F1239" }, dark: { tile: "#4C0519", ink: "#FDA4AF" } };
const SKY = { light: { tile: "#E0F2FE", ink: "#075985" }, dark: { tile: "#082F49", ink: "#7DD3FC" } };
const AMBER = { light: { tile: "#FEF3C7", ink: "#92400E" }, dark: { tile: "#451A03", ink: "#FCD34D" } };
const GREEN = { light: { tile: "#DCFCE7", ink: "#166534" }, dark: { tile: "#052E16", ink: "#86EFAC" } };

export const GAMES_TOGETHER: GameTile[] = [
  { id: "imposter", title: "imposterTitle", tagline: "imposterTagline", tag: "imposterTag", ...PURPLE },
  { id: "word", title: "wordTitle", tagline: "wordTagline", tag: "wordTag", ...BLUE },
  { id: "wolf", title: "wolfTitle", tagline: "wolfTagline", tag: "wolfTag", ...INDIGO },
  { id: "potato", title: "potatoTitle", tagline: "potatoTagline", tag: "potatoTag", ...ORANGE },
  { id: "who", title: "whoTitle", tagline: "whoTagline", tag: "whoTag", ...EMERALD },
  { id: "scale", title: "scaleTitle", tagline: "scaleTagline", tag: "scaleTag", ...TEAL },
  { id: "clue", title: "clueTitle", tagline: "clueTagline", tag: "clueTag", ...ROSE },
];

export const GAMES_ALONE: GameTile[] = [
  { id: "secret", title: "secretTitle", tagline: "secretTagline", tag: "secretTag", ...INDIGO },
  { id: "plane", title: "planeTitle", tagline: "planeTagline", tag: "planeTag", ...SKY },
  { id: "tower", title: "towerTitle", tagline: "towerTagline", tag: "towerTag", ...AMBER },
  { id: "bills", title: "huntTitle", tagline: "huntTagline", tag: "huntTag", ...GREEN },
];
