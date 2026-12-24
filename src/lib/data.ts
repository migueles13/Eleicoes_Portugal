import { feature, merge } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";

export type Rec = {
  n: string; // nome
  i: number; // inscritos
  v?: number; // votantes
  b?: number; // brancos
  u?: number; // nulos
  mt?: number; // mandatos totais
  r: [number, number][]; // [índice do partido, votos] ordenado desc
  m?: [number, number][]; // mandatos
  p?: [number, number][]; // presidentes (autárquicas)
};

export type ElectionMeta = {
  id: string;
  type: "AR" | "PR" | "PE" | "AL" | "ALRAM" | "ALRAA";
  date: string;
  year: number;
  name: string;
  round?: number;
  body?: "CM" | "AM" | "AF";
  bodyName?: string;
  note?: string;
  hasFreg: boolean;
  counts: Record<string, number>;
  top?: [string, number][];
  votantes?: number;
  inscritos?: number;
};

export type Election = ElectionMeta & {
  parties: string[];
  total?: Rec;
  nacional?: Rec;
  mundo: Record<string, Rec>;
  pais: Record<string, Rec>;
  distrito: Record<string, Rec>;
  /** círculos de ilha (só nas regionais dos Açores) */
  ilha?: Record<string, Rec>;
  concelho: Record<string, Rec>;
};

export type Level = "distrito" | "ilha" | "concelho" | "freguesia" | "nuts2" | "nuts3" | "mundo";

export const LEVEL_NAMES: Record<Level, string> = {
  distrito: "Distritos",
  ilha: "Ilhas",
  concelho: "Concelhos",
  freguesia: "Freguesias",
  nuts3: "NUTS III",
  nuts2: "NUTS II",
  mundo: "Mundo",
};

export const DISTRICTS: Record<string, string> = {
  "010000": "Aveiro", "020000": "Beja", "030000": "Braga", "040000": "Bragança", "050000": "Castelo Branco",
  "060000": "Coimbra", "070000": "Évora", "080000": "Faro", "090000": "Guarda", "100000": "Leiria",
  "110000": "Lisboa", "120000": "Portalegre", "130000": "Porto", "140000": "Santarém", "150000": "Setúbal",
  "160000": "Viana do Castelo", "170000": "Vila Real", "180000": "Viseu", "300000": "Madeira", "400000": "Açores",
};

/** ilhas dos Açores: os dois primeiros algarismos dos códigos dos seus concelhos */
export const ISLANDS: Record<string, string> = {
  "410000": "Santa Maria", "420000": "São Miguel", "430000": "Terceira", "440000": "Graciosa", "450000": "São Jorge",
  "460000": "Pico", "470000": "Faial", "480000": "Flores", "490000": "Corvo",
};

/** eleições regionais: região de cada tipo e o primeiro algarismo dos seus códigos */
export type RegionType = "ALRAM" | "ALRAA";
export const REGIONS: Record<RegionType, { name: string; full: string; prefix: "3" | "4"; levels: Level[] }> = {
  ALRAA: { name: "Açores", full: "Região Autónoma dos Açores", prefix: "4", levels: ["ilha", "concelho", "freguesia"] },
  ALRAM: { name: "Madeira", full: "Região Autónoma da Madeira", prefix: "3", levels: ["concelho", "freguesia"] },
};
/** níveis com dados numa eleição regional (antes de 2007 na Madeira e de 2024 nos Açores só há os círculos) */
export const regionLevels = (type: RegionType, concelhos: number, hasFreg: boolean): Level[] =>
  REGIONS[type].levels.filter((l) => (l === "freguesia" ? hasFreg : l === "concelho" ? concelhos > 0 : true));
export const regionOf = (type?: string) => (type === "ALRAM" || type === "ALRAA" ? REGIONS[type] : null);

const base = (p: string) => `${import.meta.env.BASE_URL}data/${p}`;
const jsonCache = new Map<string, Promise<any>>();
export type Photo = { img: string; author: string; license: string; source: string; wiki: string };
/** chave usada nos ficheiros de fotos: maiúsculas, sem acentos, espaços simples */
export const photoKey = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
export const photoUrl = (ph: Photo) => `${import.meta.env.BASE_URL}${ph.img}`;
export function loadPhotosPR(): Promise<Record<string, Photo>> {
  return loadJSON<Record<string, Photo>>("photos_pr.json").catch(() => ({}));
}

export function loadJSON<T = any>(p: string): Promise<T> {
  let pr = jsonCache.get(p);
  if (!pr) {
    pr = fetch(base(p)).then((r) => {
      if (!r.ok) throw new Error(`${p}: ${r.status}`);
      return r.json();
    });
    jsonCache.set(p, pr);
  }
  return pr;
}

export const loadIndex = () => loadJSON<ElectionMeta[]>("elections.json");
export const loadElection = (id: string) => loadJSON<Election>(`elections/${id}.json`);
export const loadFreg = (id: string) => loadJSON<Record<string, Rec>>(`elections/${id}.freg.json`);

export type GeoProps = { id: string; name: string; d?: string; n3?: string; n2?: string };
export type Geo = FeatureCollection<Geometry, GeoProps>;

export type BaseGeo = { concelhos: Geo; distritos: Geo; ilhas: Geo; nuts3: Geo; nuts2: Geo };

export async function loadBaseGeo(): Promise<BaseGeo> {
  const t = await loadJSON<any>("geo/base.topo.json");
  const fc = (k: string) => feature(t, t.objects[k]) as unknown as Geo;
  const distritos = fc("distritos");
  distritos.features.forEach((f) => {
    f.properties.id = (f.properties as any).d;
    f.properties.name = DISTRICTS[f.properties.id] || f.properties.id;
  });
  const nuts3 = fc("nuts3");
  nuts3.features.forEach((f) => { f.properties.id = (f.properties as any).n3; f.properties.name = f.properties.id; });
  const nuts2 = fc("nuts2");
  nuts2.features.forEach((f) => { f.properties.id = (f.properties as any).n2; f.properties.name = f.properties.id; });
  // ilhas dos Açores: união dos concelhos de cada uma
  const concs = t.objects.concelhos.geometries as any[];
  const ilhas: Geo = {
    type: "FeatureCollection",
    features: Object.entries(ISLANDS).map(([id, name]) => ({
      type: "Feature",
      properties: { id, name },
      geometry: merge(t, concs.filter((g) => g.properties.id.startsWith(id.slice(0, 2)))) as Geometry,
    })),
  };
  return { concelhos: fc("concelhos"), distritos, ilhas, nuts3, nuts2 };
}

export function fregGeoFor(date: string): string {
  if (date < "2013-09-29") return "freg2012";
  if (date < "2025-10-12") return "freg2024";
  return "freg2025";
}

const fregGeoCache = new Map<string, Promise<Geo>>();
/** geometria das freguesias (convertida uma só vez por mapa) */
export function loadFregGeo(name: string): Promise<Geo> {
  let pr = fregGeoCache.get(name);
  if (!pr) {
    pr = loadFregGeoRaw(name);
    pr.catch(() => fregGeoCache.delete(name));
    fregGeoCache.set(name, pr);
  }
  return pr;
}

async function loadFregGeoRaw(name: string): Promise<Geo> {
  try {
    const t = await loadJSON<any>(`geo/${name}.topo.json`);
    const fc = feature(t, t.objects.freguesias) as unknown as Geo;
    fc.features.forEach((f) => { if (f.properties.name) f.properties.name = titleCase(f.properties.name); });
    return fc;
  } catch (e) {
    if (name === "freg2025") return loadFregGeo("freg2024");
    throw e;
  }
}

export async function loadWorld(): Promise<Geo> {
  const t = await loadJSON<any>("geo/world.topo.json");
  const fc = feature(t, t.objects.countries) as unknown as Geo;
  fc.features.forEach((f: any) => { f.properties = { id: String(f.id).padStart(3, "0"), name: f.properties.name }; });
  return fc;
}

// ----------------------------------------------------------------------------
// Utilitários de resultados
// ----------------------------------------------------------------------------
export function sumRecs(recs: Rec[], name: string): Rec {
  const votes = new Map<number, number>();
  const seats = new Map<number, number>();
  const pres = new Map<number, number>();
  let i = 0, v = 0, b = 0, u = 0;
  for (const r of recs) {
    i += r.i || 0; v += r.v || 0; b += r.b || 0; u += r.u || 0;
    for (const [p, x] of r.r) votes.set(p, (votes.get(p) || 0) + x);
    for (const [p, x] of r.m || []) seats.set(p, (seats.get(p) || 0) + x);
    for (const [p, x] of r.p || []) pres.set(p, (pres.get(p) || 0) + x);
  }
  const out: Rec = { n: name, i, v, b, u, r: [...votes.entries()].sort((a, b) => b[1] - a[1]) };
  if (seats.size) out.m = [...seats.entries()].sort((a, b) => b[1] - a[1]);
  if (pres.size) out.p = [...pres.entries()].sort((a, b) => b[1] - a[1]);
  return out;
}

/** votos válidos = soma dos votos nos partidos */
export const validVotes = (r: Rec) => r.r.reduce((s, x) => s + x[1], 0);

export function winner(r?: Rec): { p: number; share: number; margin: number } | null {
  if (!r || !r.r.length) return null;
  const tot = validVotes(r);
  if (!tot) return null;
  const [a, b] = r.r;
  return { p: a[0], share: a[1] / tot, margin: (a[1] - (b ? b[1] : 0)) / tot };
}

export function turnout(r?: Rec): number | null {
  if (!r || !r.i || r.v == null) return null;
  return r.v / r.i;
}

export const fmtInt = (n?: number | null) => (n == null ? "—" : n.toLocaleString("pt-PT"));
export const fmtPct = (x?: number | null, d = 1) => (x == null || !isFinite(x) ? "—" : (x * 100).toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%");

export const fmtDate = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });

export const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const SMALL = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "em"]);
/** "SANTA MARIA DOS OLIVAIS" -> "Santa Maria dos Olivais" (só se estiver tudo em maiúsculas) */
export function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .split(/(\s+|-|\()/)
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join("");
}
