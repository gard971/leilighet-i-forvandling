/** Simple furniture made of boxes. All sizes are metres; the back of a piece is its -z side. */
export interface Part { x: number; y: number; z: number; w: number; h: number; d: number; color: string }
export interface FurnitureType { id: string; label: string; group: "mobler" | "kjokken"; w: number; d: number; h: number; parts: Part[] }

const WOOD = "#b98d5f", FABRIC = "#8a9188", WHITE = "#f2efe8", DARK = "#33312e", STEEL = "#b9bcbd", TOP = "#5b5650", LINEN = "#ece7dc";
const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0): Part => ({ x, y, z, w, h, d, color });

function legs(w: number, d: number, h: number, color: string, t = 0.06): Part[] {
  const x = w / 2 - t, z = d / 2 - t;
  return [box(t, h, t, color, -x, 0, -z), box(t, h, t, color, x, 0, -z), box(t, h, t, color, -x, 0, z), box(t, h, t, color, x, 0, z)];
}
const table = (w: number, d: number, h: number, color = WOOD): Part[] => [box(w, 0.04, d, color, 0, h - 0.04), ...legs(w, d, h - 0.04, color)];
const seat = (w: number, d: number): Part[] => [
  box(w, 0.42, d, FABRIC),
  box(w, 0.38, 0.2, FABRIC, 0, 0.42, -d / 2 + 0.1),
  box(0.18, 0.2, d - 0.2, FABRIC, -w / 2 + 0.09, 0.42, 0.1),
  box(0.18, 0.2, d - 0.2, FABRIC, w / 2 - 0.09, 0.42, 0.1),
];
const bed = (w: number): Part[] => [
  box(w, 0.3, 2, WOOD),
  box(w - 0.04, 0.2, 1.96, LINEN, 0, 0.3),
  box(w, 0.9, 0.08, WOOD, 0, 0, -1.04),
  ...(w > 1.2 ? [box(0.6, 0.1, 0.4, WHITE, -w / 4, 0.5, -0.72), box(0.6, 0.1, 0.4, WHITE, w / 4, 0.5, -0.72)] : [box(0.6, 0.1, 0.4, WHITE, 0, 0.5, -0.72)]),
];
// Kitchen base unit: dark plinth, white body and a worktop that reaches slightly past the front.
const base = (w: number, d = 0.6): Part[] => [box(w, 0.1, d - 0.06, DARK, 0, 0, -0.03), box(w, 0.76, d, WHITE, 0, 0.1), box(w, 0.04, d + 0.02, TOP, 0, 0.86, 0.01)];

export const FURNITURE: FurnitureType[] = [
  { id: "sofa", label: "Sofa", group: "mobler", w: 2.1, d: 0.9, h: 0.8, parts: seat(2.1, 0.9) },
  { id: "lenestol", label: "Lenestol", group: "mobler", w: 0.85, d: 0.85, h: 0.8, parts: seat(0.85, 0.85) },
  { id: "salongbord", label: "Salongbord", group: "mobler", w: 1.1, d: 0.6, h: 0.42, parts: table(1.1, 0.6, 0.42) },
  { id: "spisebord", label: "Spisebord", group: "mobler", w: 1.6, d: 0.9, h: 0.75, parts: table(1.6, 0.9, 0.75) },
  { id: "stol", label: "Stol", group: "mobler", w: 0.45, d: 0.45, h: 0.9, parts: [box(0.45, 0.05, 0.45, WOOD, 0, 0.42), box(0.45, 0.43, 0.04, WOOD, 0, 0.47, -0.205), ...legs(0.45, 0.45, 0.42, WOOD, 0.04)] },
  { id: "dobbeltseng", label: "Dobbeltseng 160", group: "mobler", w: 1.6, d: 2.08, h: 0.9, parts: bed(1.6) },
  { id: "enkeltseng", label: "Enkeltseng 90", group: "mobler", w: 0.9, d: 2.08, h: 0.9, parts: bed(0.9) },
  { id: "skrivebord", label: "Skrivebord", group: "mobler", w: 1.4, d: 0.7, h: 0.74, parts: table(1.4, 0.7, 0.74, WHITE) },
  { id: "tvbenk", label: "TV-benk", group: "mobler", w: 1.6, d: 0.4, h: 0.45, parts: [box(1.6, 0.45, 0.4, WOOD)] },
  { id: "kommode", label: "Kommode", group: "mobler", w: 0.8, d: 0.45, h: 0.85, parts: [box(0.8, 0.85, 0.45, WHITE)] },
  { id: "garderobe", label: "Garderobeskap", group: "mobler", w: 1, d: 0.6, h: 2.1, parts: [box(1, 2.1, 0.6, WHITE)] },
  { id: "bokhylle", label: "Bokhylle", group: "mobler", w: 0.8, d: 0.3, h: 2, parts: [box(0.8, 2, 0.3, WOOD)] },
  { id: "benkeskap60", label: "Benkeskap 60", group: "kjokken", w: 0.6, d: 0.6, h: 0.9, parts: base(0.6) },
  { id: "benkeskap80", label: "Benkeskap 80", group: "kjokken", w: 0.8, d: 0.6, h: 0.9, parts: base(0.8) },
  { id: "vask", label: "Benk med vask", group: "kjokken", w: 0.8, d: 0.6, h: 0.9, parts: [...base(0.8), box(0.5, 0.012, 0.4, STEEL, 0, 0.9)] },
  { id: "platetopp", label: "Benk med platetopp", group: "kjokken", w: 0.6, d: 0.6, h: 0.9, parts: [...base(0.6), box(0.56, 0.012, 0.5, DARK, 0, 0.9)] },
  { id: "overskap60", label: "Overskap 60", group: "kjokken", w: 0.6, d: 0.35, h: 0.7, parts: [box(0.6, 0.7, 0.35, WHITE, 0, 1.45)] },
  { id: "hoyskap", label: "Høyskap", group: "kjokken", w: 0.6, d: 0.6, h: 2.1, parts: [box(0.6, 0.1, 0.54, DARK, 0, 0, -0.03), box(0.6, 2, 0.6, WHITE, 0, 0.1)] },
  { id: "kjoleskap", label: "Kjøleskap", group: "kjokken", w: 0.6, d: 0.65, h: 1.85, parts: [box(0.6, 1.85, 0.65, STEEL)] },
  { id: "kjokkenoy", label: "Kjøkkenøy", group: "kjokken", w: 1.8, d: 0.9, h: 0.9, parts: [box(1.74, 0.1, 0.8, DARK), box(1.8, 0.76, 0.86, WHITE, 0, 0.1), box(1.86, 0.04, 0.92, TOP, 0, 0.86)] },
];

export const furnitureType = (id: string): FurnitureType | undefined => FURNITURE.find((f) => f.id === id);
