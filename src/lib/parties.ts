// Cores e nomes de partidos / candidatos.

const strip = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

export const COLORS = {
  PSD: "#F68A21",
  PS: "#F0619A",
  CDU: "#E3262E",
  CDS: "#3FA9F5",
  BE: "#B4134B",
  CH: "#3949AB",
  IL: "#00C2E0",
  LIVRE: "#8CC63E",
  PAN: "#1BA39C",
  JPP: "#2BB673",
  PRD: "#2E9E5B",
  PPM: "#6D5BD0",
  UDP: "#8E1B1B",
  MRPP: "#C2410C",
  ADN: "#7C5F3B",
  IND: "#A78BFA",
  OTHER: "#8B95A7",
};

export const FAMILY_NAMES: Record<string, string> = {
  PSD: "PSD / AD",
  PS: "PS",
  CDU: "PCP / CDU",
  CDS: "CDS-PP",
  BE: "Bloco de Esquerda",
  CH: "Chega",
  IL: "Iniciativa Liberal",
  LIVRE: "Livre",
  PAN: "PAN",
  JPP: "JPP",
  PRD: "PRD",
  PPM: "PPM",
  UDP: "UDP",
  MRPP: "PCTP/MRPP",
  ADN: "ADN",
  IND: "Independentes / Grupos de cidadãos",
  OTHER: "Outros",
};

// Candidatos presidenciais -> família (cor)
const CANDIDATES: [RegExp, string, string?][] = [
  [/RAMALHO EANES/, "EANES", "#2F9E8F"],
  [/OTELO/, "OTELO", "#9F1239"],
  [/PINHEIRO DE AZEVEDO/, "OTHER"],
  [/OCTAVIO PATO/, "CDU"],
  [/SOARES CARNEIRO/, "PSD"],
  [/GALVAO DE MELO/, "OTHER"],
  [/AIRES RODRIGUES/, "OTHER"],
  [/PIRES VELOSO/, "OTHER"],
  [/MARIO SOARES/, "PS"],
  [/FREITAS DO AMARAL/, "CDS"],
  [/SALGADO ZENHA/, "PRD"],
  [/PINTASILGO/, "PINTASILGO", "#9C4DCC"],
  [/BASILIO HORTA/, "CDS"],
  [/CARVALHAS/, "CDU"],
  [/CARLOS MARQUES/, "UDP"],
  [/JORGE SAMPAIO/, "PS"],
  [/CAVACO SILVA/, "PSD"],
  [/FERREIRA DO AMARAL/, "PSD"],
  [/ANTONIO ABREU/, "CDU"],
  [/FERNANDO ROSAS/, "BE"],
  [/GARCIA PEREIRA/, "MRPP"],
  [/MANUEL ALEGRE/, "ALEGRE", "#E57399"],
  [/JERONIMO DE SOUSA/, "CDU"],
  [/LOUCA/, "BE"],
  [/FERNANDO NOBRE/, "NOBRE", "#7E6BC4"],
  [/FRANCISCO LOPES/, "CDU"],
  [/DEFENSOR MOURA/, "OTHER"],
  [/JOSE (MANUEL )?COELHO/, "OTHER"],
  [/MARCELO/, "PSD"],
  [/SAMPAIO DA NOVOA/, "NOVOA", "#26A69A"],
  [/MARISA MATIAS/, "BE"],
  [/EDGAR SILVA/, "CDU"],
  [/MARIA DE BELEM/, "BELEM", "#F49AC1"],
  [/ANA GOMES/, "ANAGOMES", "#F7A1C4"],
  [/ANDRE VENTURA/, "CH"],
  [/JOAO FERREIRA/, "CDU"],
  [/MAYAN/, "IL"],
  [/VITORINO SILVA|TINO/, "OTHER"],
  [/SEGURO/, "PS"],
  [/COTRIM/, "IL"],
  [/GOUVEIA E MELO/, "GMELO", "#4F7C8A"],
  [/MARQUES MENDES/, "PSD"],
  [/CATARINA MARTINS/, "BE"],
  [/ANTONIO FILIPE/, "CDU"],
  [/JORGE PINTO/, "LIVRE"],
];

const extra: Record<string, string> = {};
for (const [, fam, col] of CANDIDATES) if (col) extra[fam] = col;

export function family(label: string): string {
  const s = strip(label);
  for (const [re, fam] of CANDIDATES) if (re.test(s)) return fam;
  const t = s.replace(/\s/g, "");
  const parts = t.split(/[.\/\-+,;]|\bE\b/).filter(Boolean);
  const has = (x: string) => parts.includes(x);
  if (/GRUPO|CIDADA|INDEPEND|MOVIMENTO/.test(s)) return "IND";
  // grupos parlamentares históricos
  if (/^(PEV|MDP)/.test(t)) return "CDU";
  if (t === "AD-A") return "CDS"; // Aliança Democrática-Açores (1992): CDS e PPM, sem o PSD
  if (t === "UEDS" || t === "ASDI") return "PS";
  if (has("PPD") || has("PSD") || t === "AD" || t.startsWith("AD") && t.length <= 4) return "PSD";
  if (t === "APU" || t === "FEPU" || t === "CDU" || has("PCP") || t.startsWith("PCP")) return "CDU";
  if (has("PS") || t === "FRS") return "PS";
  if (has("CDS") || t.startsWith("CDS")) return "CDS";
  if (t.startsWith("B.E") || has("BE")) return "BE";
  if (t === "CH" || t.startsWith("CH.") || has("CH")) return "CH";
  if (t === "IL" || has("IL")) return "IL";
  if (t === "L" || t.startsWith("L/") || t === "LIVRE" || has("L")) return "LIVRE";
  if (t === "PAN" || has("PAN")) return "PAN";
  if (t === "JPP" || has("JPP")) return "JPP";
  if (t === "PRD") return "PRD";
  if (t === "PPM" || t === "PPM/PDA" || t === "PPM-PND") return "PPM";
  if (t.startsWith("UDP")) return "UDP";
  if (t.includes("MRPP") || t === "PCTP") return "MRPP";
  if (t === "ADN") return "ADN";
  if (s.length > 14) return "IND";
  return "OTHER";
}

const cache = new Map<string, string>();
export function partyColor(label: string): string {
  if (!label) return COLORS.OTHER;
  let c = cache.get(label);
  if (c) return c;
  const fam = family(label);
  c = (COLORS as Record<string, string>)[fam] || extra[fam] || COLORS.OTHER;
  cache.set(label, c);
  return c;
}

const PRETTY: Record<string, string> = {
  "PPD/PSD.CDS-PP": "AD (PSD/CDS)",
  "FP.PPD/PSD.CDS-PP": "Força Portugal (PSD/CDS)", // Europeias de 2004
  "PAF.PPD/PSD.CDS-PP": "Portugal à Frente (PSD/CDS)", // Legislativas de 2015
  "AP.PPD/PSD.CDS-PP": "Aliança Portugal (PSD/CDS)", // Europeias de 2014
  "MP.PPD/PSD.CDS-PP": "Madeira Primeiro (PSD/CDS)", // Legislativas de 2022, só na Madeira
  "SM.PPD/PSD.CDS-PP": "Somos Madeira (PSD/CDS)", // Regionais da Madeira de 2023
  "RA.PPD/PSD.CDS-PP.PPM": "PSD/CDS/PPM", // Regionais dos Açores de 2024
  "PS-PTP-PAN-MPT": "Mudança (PS/PTP/PAN/MPT)", // Regionais da Madeira de 2015
  "CA.PPD/PSD.CDS-PP": "Coligação Açores (PSD/CDS)", // Regionais dos Açores de 2004
  "AD-A": "AD-Açores (CDS/PPM)", // Regionais dos Açores de 1992
  "PPM.CDS-PP": "PPM/CDS", // Regionais dos Açores de 2020, só no Corvo
  "UDA/PDA": "PDA",
  "PPD/PSD.CDS-PP.PPM": "AD (PSD/CDS/PPM)",
  "PPD/PSD.CDS.PPM": "AD (PSD/CDS/PPM)",
  "PPD/PSD": "PSD",
  PPD: "PPD",
  "PCP-PEV": "CDU",
  "PCP/PEV": "CDU",
  "PCP - PEV": "CDU",
  "B.E.": "BE",
  CH: "Chega",
  "R.I.R.": "RIR",
};

const titleName = (s: string) =>
  s === s.toUpperCase() && s.length > 6 && /\s/.test(s)
    ? s.toLowerCase().replace(/\s+/g, " ").replace(/(^|\s)(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Dos|Das|E)\s/g, (m) => m.toLowerCase())
    : s;

/** Listas que são a mesma coligação (ex.: AD com PPM nos Açores) contam como uma só
 *  na legenda e no hemiciclo; devolve a sigla representativa do grupo. */
const GROUPS: [RegExp, string][] = [[/^PPD\/PSD\.CDS(-PP)?(\.PPM)?$/, "PPD/PSD.CDS-PP"]];
export function partyGroup(label: string): string {
  for (const [re, g] of GROUPS) if (re.test(label)) return g;
  return label;
}
const GROUP_NAMES: Record<string, string> = {
  "PPD/PSD.CDS-PP": "AD",
  "FP.PPD/PSD.CDS-PP": "Força Portugal",
  "PAF.PPD/PSD.CDS-PP": "Portugal à Frente",
  "AP.PPD/PSD.CDS-PP": "Aliança Portugal",
  "MP.PPD/PSD.CDS-PP": "Madeira Primeiro",
  "SM.PPD/PSD.CDS-PP": "Somos Madeira",
  "CA.PPD/PSD.CDS-PP": "Coligação Açores",
};
export function groupLabel(g: string): string {
  return GROUP_NAMES[g] || partyLabel(g);
}

export function partyLabel(label: string): string {
  if (!label) return "—";
  return PRETTY[label] || titleName(label);
}

/** cor com transparência para a intensidade da vitória */
export function shade(hex: string, t: number): string {
  // mistura com o fundo escuro do mapa
  const bg = [24, 30, 42];
  const h = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const k = Math.max(0.25, Math.min(1, t));
  const m = rgb.map((v, i) => Math.round(bg[i] + (v - bg[i]) * k));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}
