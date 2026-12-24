import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import MapView, { type Insets } from "./components/MapView";
import Navigator from "./components/Navigator";
import ResultsPanel from "./components/ResultsPanel";
import Timeline from "./components/Timeline";
import Upcoming from "./components/Upcoming";
import HistoryPage from "./components/HistoryPage";
import Legend from "./components/Legend";
import DeputadosPage from "./components/DeputadosPage";
import {
  loadIndex, loadElection, loadFreg, loadBaseGeo, loadFregGeo, loadWorld, fregGeoFor, sumRecs, winner, turnout,
  DISTRICTS, ISLANDS, regionOf, regionLevels, type RegionType, type BaseGeo, type Election, type ElectionMeta, type Geo, type Level, type Rec, fmtPct,
} from "./lib/data";
import { partyColor, partyLabel, shade } from "./lib/parties";
import { countryIso } from "./lib/countries";

export type Tab = "AR" | "PR" | "AL" | "PE" | "RG" | "HIST" | "NEXT";
export type Mode = "winner" | "party" | "turnout";
export type Sel = { level: Level; code: string } | null;

const TABS: { id: Tab; label: string }[] = [
  { id: "AR", label: "Legislativas" },
  { id: "PR", label: "Presidenciais" },
  { id: "AL", label: "Autárquicas" },
  { id: "PE", label: "Europeias" },
  { id: "RG", label: "Regionais" },
  { id: "HIST", label: "Antes de 1974" },
  { id: "NEXT", label: "Próximas eleições" },
];

const tabOf = (m: ElectionMeta): Tab => (regionOf(m.type) ? "RG" : (m.type as Tab));

/** território acima; nas regionais a raiz é a região (nos Açores há ainda a ilha) */
export function parentOf(level: Level, code: string, type?: string): { level: Level; code: string } | null {
  if (level === "freguesia") return { level: "concelho", code: code.slice(0, 4) + "00" };
  const region = regionOf(type);
  if (level === "concelho" && region) return region.levels.includes("ilha") ? { level: "ilha", code: code.slice(0, 2) + "0000" } : null;
  if (level === "concelho") return { level: "distrito", code: code[0] === "3" ? "300000" : code[0] === "4" ? "400000" : code.slice(0, 2) + "0000" };
  return null;
}

/** largura/altura da janela (para o modo telemóvel) */
function useViewport() {
  const [v, setV] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const h = () => setV({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return v;
}
export const MOBILE_MAX = 1100;

/** vista inicial: autárquicas por concelho, regionais pelo nível mais alto da região, as restantes por distrito */
const defaultLevel = (m: ElectionMeta): Level => regionOf(m.type)?.levels[0] || (m.type === "AL" ? "concelho" : "distrito");
/** o nível existe nesta eleição? (ilhas só nas regionais dos Açores; distritos, NUTS e mundo só nas nacionais) */
const hasLevel = (m: ElectionMeta, l: Level) => regionOf(m.type) ? regionLevels(m.type as RegionType, m.counts.concelho, m.hasFreg).includes(l) : l !== "ilha";
/** a seleção, se fizer sentido nesta eleição; sem dados a esse nível sobe para o território acima (ex.: concelho → ilha) */
const keepSel = (m: ElectionMeta, s: Sel): Sel => {
  const r = regionOf(m.type);
  if (s && r && s.code[0] !== r.prefix) return null;
  while (s && !hasLevel(m, s.level)) s = parentOf(s.level, s.code, m.type);
  return s;
};

/** só os territórios da região (códigos começados por `prefix`); guarda o resultado para reaproveitar os caminhos do mapa */
const CUTS = new WeakMap<Geo, Record<string, Geo>>();
function cut(g: Geo | null | undefined, prefix?: string): Geo | null {
  if (!g || !prefix) return g || null;
  let byP = CUTS.get(g);
  if (!byP) CUTS.set(g, (byP = {}));
  return (byP[prefix] ||= { ...g, features: g.features.filter((f) => f.properties.id?.[0] === prefix) });
}

function readHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
  const [sl, sc] = (h[2] || "").split(":");
  return { id: h[0] || "", level: (h[1] as Level) || "", sel: sc ? { level: sl as Level, code: sc } : null, deps: h.includes("deputados") };
}

export default function App() {
  const [index, setIndex] = useState<ElectionMeta[]>([]);
  const [tab, setTab] = useState<Tab>("AR");
  const [eid, setEid] = useState<string>("");
  const [el, setEl] = useState<Election | null>(null);
  const [fregState, setFregState] = useState<{ id: string; data: Record<string, Rec> } | null>(null);
  const [baseGeo, setBaseGeo] = useState<BaseGeo | null>(null);
  const [fregGeo, setFregGeo] = useState<Geo | null>(null);
  const [world, setWorld] = useState<Geo | null>(null);
  const [level, setLevel] = useState<Level>("distrito");
  const [sel, setSel] = useState<Sel>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("winner");
  const [focusParty, setFocusParty] = useState<string>("");
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [panelsOpen, setPanelsOpen] = useState({ nav: true, res: true });
  const vp = useViewport();
  const mobile = vp.w <= MOBILE_MAX;
  // telemóvel: painéis como folhas inferiores, uma de cada vez
  const [sheet, setSheet] = useState<"nav" | "res" | null>(null);
  // lista de deputados eleitos aberta (círculo filtrado ou todos)
  const [deps, setDeps] = useState<{ circle: string | null } | null>(null);

  // arranque
  useEffect(() => {
    Promise.all([loadIndex(), loadBaseGeo()]).then(([idx, g]) => {
      setIndex(idx);
      setBaseGeo(g);
      const apply = () => {
        const h = readHash();
        const m = idx.find((x) => x.id === h.id);
        if (m) {
          setTab(tabOf(m));
          setEid(m.id);
          setLevel(h.level && hasLevel(m, h.level) ? h.level : defaultLevel(m));
          const s = keepSel(m, h.sel);
          setSel(s);
          setFocus(s ? s.code : null);
          setDeps(h.deps && (m.type === "AR" || m.type === "PE") ? { circle: h.sel?.level === "distrito" ? h.sel.code : null } : null);
        } else if (!h.id) {
          const last = [...idx].reverse().find((x) => x.type === "AR");
          if (last) setEid(last.id);
        }
      };
      apply();
      window.addEventListener("hashchange", apply);
    });
  }, []);

  // carregar eleição
  useEffect(() => {
    if (!eid) return;
    setLoading(true);
    loadElection(eid).then((e) => {
      setEl(e);
      setLoading(false);
      setFocusParty((fp) => (e.parties.includes(fp) ? fp : e.parties[0]));
    });
  }, [eid]);

  // nível freguesia: dados + geometria
  const meta = index.find((x) => x.id === eid);
  // regionais: o mapa mostra só a região da eleição escolhida
  const region = regionOf(meta?.type);
  const prefix = region?.prefix;
  const lastRegion = useRef<RegionType>("ALRAM");
  if (region) lastRegion.current = meta!.type as RegionType;
  useEffect(() => {
    if (!el || level !== "freguesia" || !el.hasFreg) return;
    const id = el.id;
    loadFreg(id).then((data) => setFregState({ id, data }));
  }, [el, level]);
  const freg = fregState && el && fregState.id === el.id ? fregState.data : null;
  const fregGeoName = el ? fregGeoFor(el.date) : "";
  useEffect(() => {
    if (!fregGeoName) return;
    if (level !== "freguesia") {
      // pré-carregar as freguesias quando o browser estiver livre: abrir o nível fica imediato
      if (!el?.hasFreg) return;
      const idle = (window as any).requestIdleCallback || ((f: () => void) => setTimeout(f, 1500));
      const h = idle(() => { loadFregGeo(fregGeoName); loadFreg(el.id); });
      return () => ((window as any).cancelIdleCallback || clearTimeout)(h);
    }
    loadFregGeo(fregGeoName).then(setFregGeo);
  }, [level, fregGeoName, el?.id, el?.hasFreg]);
  useEffect(() => {
    if (level === "mundo" && !world) loadWorld().then(setWorld);
  }, [level, world]);

  // telemóvel: a barra de separadores não cabe toda, desliza até ao ativo
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabsRef.current, a = nav?.querySelector<HTMLElement>(".tab.active");
    if (nav && a) nav.scrollTo({ left: a.offsetLeft - nav.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: "smooth" });
  }, [tab, mobile]);

  // hash para partilhar
  useEffect(() => {
    if (!eid) return;
    const parts = [eid, level, sel ? sel.level + ":" + sel.code : "", deps ? "deputados" : ""].filter(Boolean);
    if (tab === "HIST" || tab === "NEXT") return;
    history.replaceState(null, "", "#/" + parts.join("/"));
  }, [eid, level, sel, tab, deps]);

  // mapa concelho -> NUTS
  const concMeta = useMemo(() => {
    const m = new Map<string, { name: string; n3: string; n2: string; d: string }>();
    baseGeo?.concelhos.features.forEach((f) => m.set(f.properties.id, { name: f.properties.name, n3: f.properties.n3!, n2: f.properties.n2!, d: f.properties.d! }));
    return m;
  }, [baseGeo]);

  const nutsRecs = useMemo(() => {
    const out = { nuts3: {} as Record<string, Rec>, nuts2: {} as Record<string, Rec> };
    if (!el) return out;
    const g3 = new Map<string, Rec[]>(), g2 = new Map<string, Rec[]>();
    for (const [c, r] of Object.entries(el.concelho)) {
      const m = concMeta.get(c);
      if (!m) continue;
      (g3.get(m.n3) || g3.set(m.n3, []).get(m.n3)!).push(r);
      (g2.get(m.n2) || g2.set(m.n2, []).get(m.n2)!).push(r);
    }
    g3.forEach((rs, k) => (out.nuts3[k] = sumRecs(rs, k)));
    g2.forEach((rs, k) => (out.nuts2[k] = sumRecs(rs, k)));
    return out;
  }, [el, concMeta]);

  // países: ISO -> registo
  const worldRecs = useMemo(() => {
    const m: Record<string, Rec & { mai: string }> = {};
    if (!el) return m;
    for (const [code, r] of Object.entries(el.pais)) {
      const iso = countryIso(r.n);
      if (iso && !m[iso]) m[iso] = { ...r, mai: code };
    }
    return m;
  }, [el]);

  const recsFor = useCallback(
    (lvl: Level): Record<string, Rec> => {
      if (!el) return {};
      if (lvl === "distrito") return el.distrito;
      if (lvl === "ilha") return el.ilha || {};
      if (lvl === "concelho") return el.concelho;
      if (lvl === "freguesia") return freg || {};
      if (lvl === "nuts3") return nutsRecs.nuts3;
      if (lvl === "nuts2") return nutsRecs.nuts2;
      return worldRecs;
    },
    [el, freg, nutsRecs, worldRecs]
  );

  const recs = recsFor(level);

  // nas regionais, só os territórios da região
  const concelhos = useMemo(() => cut(baseGeo?.concelhos, prefix), [baseGeo, prefix]);
  const features: Geo | null = useMemo(() => {
    if (!baseGeo) return null;
    if (level === "distrito") return cut(baseGeo.distritos, prefix);
    if (level === "ilha") return baseGeo.ilhas;
    if (level === "concelho") return concelhos;
    if (level === "nuts3") return baseGeo.nuts3;
    if (level === "nuts2") return baseGeo.nuts2;
    if (level === "freguesia") return cut(fregGeo, prefix);
    return world;
  }, [baseGeo, level, fregGeo, world, concelhos, prefix]);

  const overlay = level === "freguesia" ? concelhos : level !== "concelho" ? null : !region ? baseGeo?.distritos : region.levels.includes("ilha") ? baseGeo?.ilhas : null;

  // cores
  const fills = useMemo(() => {
    const m = new Map<string, string>();
    if (!el) return m;
    const entries = Object.entries(recs);
    if (mode === "winner") {
      for (const [c, r] of entries) {
        const w = winner(r);
        if (!w) continue;
        const t = 0.35 + Math.min(1, Math.max(0, (w.share - 0.25) / 0.45)) * 0.65;
        m.set(c, shade(partyColor(el.parties[w.p]), t));
      }
    } else if (mode === "party") {
      const pi = el.parties.indexOf(focusParty);
      const shares = entries.map(([c, r]) => {
        const tot = r.r.reduce((s, x) => s + x[1], 0) || 1;
        const v = r.r.find((x) => x[0] === pi)?.[1] || 0;
        return [c, v / tot] as const;
      });
      const max = Math.max(0.01, ...shares.map((s) => s[1]));
      const col = partyColor(focusParty);
      for (const [c, s] of shares) m.set(c, shade(col, 0.08 + 0.92 * (s / max)));
    } else {
      const ts = entries.map(([c, r]) => [c, turnout(r)] as const).filter((x) => x[1] != null) as [string, number][];
      const vals = ts.map((x) => x[1]).sort((a, b) => a - b);
      const lo = vals[Math.floor(vals.length * 0.02)] ?? 0, hi = vals[Math.floor(vals.length * 0.98)] ?? 1;
      for (const [c, t] of ts) m.set(c, shade("#5EEAD4", 0.1 + 0.9 * Math.min(1, Math.max(0, (t - lo) / (hi - lo || 1)))));
    }
    return m;
  }, [recs, el, mode, focusParty]);

  // lista de eleições do separador
  const tabElections = useMemo(() => index.filter((m) => tabOf(m) === tab && (tab !== "RG" || m.type === meta?.type)), [index, tab, meta?.type]);

  const changeTab = (t: Tab) => {
    setTab(t);
    setDeps(null);
    if (t === "HIST" || t === "NEXT") return;
    // a mais recente (nas autárquicas, da câmara municipal; nas regionais, da última região vista)
    openLast((m) => tabOf(m) === t && (t === "AL" ? m.body === "CM" : t === "RG" ? m.type === lastRegion.current : true));
  };
  const openLast = (test: (m: ElectionMeta) => boolean) => {
    const pick = [...index].reverse().find(test);
    if (!pick) return;
    setEid(pick.id);
    const s = keepSel(pick, sel);
    setLevel(s && regionOf(pick.type) ? s.level : defaultLevel(pick));
    setSel(s);
    setFocus(s ? s.code : null);
  };

  const selectTerritory = (s: Sel, zoom = true) => {
    setSel(s);
    if (mobile) setSheet(s ? "res" : null);
    if (s && s.level !== level && s.level !== "mundo") setLevel(s.level);
    if (s && s.level === "mundo") setLevel("mundo");
    if (!s) setFocus(null);
    else if (zoom) setFocus(s.code);
  };

  const nameOf = useCallback(
    (lvl: Level, code: string): string => {
      if (lvl === "distrito") return DISTRICTS[code] || el?.distrito[code]?.n || code;
      if (lvl === "ilha") return ISLANDS[code] || code;
      if (lvl === "concelho") return concMeta.get(code)?.name || el?.concelho[code]?.n || code;
      if (lvl === "freguesia") {
        const g = fregGeo?.features.find((f) => f.properties.id === code);
        return g?.properties.name || freg?.[code]?.n || code;
      }
      if (lvl === "mundo") return worldRecs[code]?.n || world?.features.find((f) => f.properties.id === code)?.properties.name || code;
      return code;
    },
    [el, concMeta, fregGeo, freg, worldRecs, world]
  );

  const selRec: Rec | undefined = sel ? recsFor(sel.level)[sel.code] : undefined;
  const nationalRec = el ? el.total || el.nacional : undefined;

  // outra eleição do mesmo separador: mantém nível e território, se existirem nela
  const pickElection = (id: string) => {
    const m = index.find((x) => x.id === id);
    if (!m) return;
    setEid(id);
    if (!hasLevel(m, level)) setLevel(defaultLevel(m));
    const s = keepSel(m, sel);
    if (s !== sel) { setSel(s); setFocus(s && focus ? s.code : null); }
  };

  // teclado: setas mudam de eleição
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const i = tabElections.findIndex((m) => m.id === eid);
      const sameBody = (m: ElectionMeta) => !meta?.body || m.body === meta.body;
      if (e.key === "ArrowRight") {
        const n = tabElections.slice(i + 1).find(sameBody);
        if (n) pickElection(n.id);
      } else if (e.key === "ArrowLeft") {
        const n = [...tabElections.slice(0, i)].reverse().find(sameBody);
        if (n) pickElection(n.id);
      } else if (e.key === "Escape") { if (deps) setDeps(null); else selectTerritory(null); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const hoverRec = hover ? recs[hover.id] : undefined;
  const hoverWin = winner(hoverRec);

  const isMap = tab !== "HIST" && tab !== "NEXT";

  // áreas ocupadas por painéis, para o mapa se enquadrar no espaço livre
  const insets: Insets = mobile
    ? { t: 168, r: 8, b: tab === "AL" || tab === "RG" ? 190 : 150, l: 8 }
    : vp.w > 1100 ? { t: 90, r: 420, b: tab === "RG" ? 150 : 110, l: 380 } : { t: 90, r: 20, b: 110, l: 20 };
  const viewInsets: Insets | undefined = mobile && sheet ? { ...insets, t: 112, b: Math.round(vp.h * 0.56) } : undefined;
  const selName = sel ? nameOf(sel.level, sel.code) : region ? region.name : "Portugal";

  return (
    <div className={"app" + (mobile && sheet ? " sheet-open" : "") + (deps && (el?.type === "AR" || el?.type === "PE") ? " deps-open" : "")}>
      <div className="bg-grad" />
      {isMap && (
        <MapView
          features={features}
          overlay={overlay}
          fills={fills}
          world={level === "mundo"}
          selected={sel ? sel.code : null}
          focus={focus}
          fitTo={baseGeo?.distritos}
          region={prefix}
          onHover={(id, x, y) => setHover(id ? { id, x, y } : null)}
          onClick={(id) => selectTerritory({ level, code: id })}
          insets={insets}
          viewInsets={viewInsets}
          showZoom={!mobile}
          compact={mobile && vp.w < vp.h}
        />
      )}

      <header className="topbar glass">
        <div className="brand" onClick={() => changeTab("AR")}>
          <img className="brand-flag" src={import.meta.env.BASE_URL + "flag-pt.svg"} alt="Bandeira de Portugal" width="36" height="24" />
          <div>
            <div className="brand-title">Atlas Eleitoral</div>
            <div className="brand-sub">Portugal</div>
          </div>
        </div>
        <nav className="tabs" ref={tabsRef}>
          {TABS.map((t) => (
            <button key={t.id} className={"tab" + (tab === t.id ? " active" : "") + (t.id === "NEXT" ? " tab-next" : "")} onClick={() => changeTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {isMap && el && (
        <>
          {(!mobile || sheet === "nav") && <Navigator
            mobile={mobile}
            open={mobile || panelsOpen.nav}
            onToggle={() => (mobile ? setSheet(null) : setPanelsOpen((p) => ({ ...p, nav: !p.nav })))}
            el={el}
            level={level}
            setLevel={(l) => { setLevel(l); setFocus(null); }}
            recs={recs}
            nameOf={nameOf}
            sel={sel}
            onSelect={selectTerritory}
            concMeta={concMeta}
            fregGeo={fregGeo}
            freg={freg}
            loadingFreg={level === "freguesia" && (!fregGeo || (el.hasFreg && !freg))}
          />}
          {(!mobile || sheet === "res") && <ResultsPanel
            mobile={mobile}
            open={mobile || panelsOpen.res}
            onToggle={() => (mobile ? setSheet(null) : setPanelsOpen((p) => ({ ...p, res: !p.res })))}
            el={el}
            sel={sel}
            rec={selRec}
            nationalRec={nationalRec}
            nameOf={nameOf}
            onSelect={selectTerritory}
            onParty={(p) => { setFocusParty(p); setMode("party"); }}
            index={index}
            onElection={pickElection}
            level={level}
            setLevel={setLevel}
            onDeputados={(circle) => { setDeps({ circle }); setSheet(null); }}
          />}
          {mobile && (
            <div className="dock glass">
              <button className={sheet === "nav" ? "on" : ""} onClick={() => setSheet(sheet === "nav" ? null : "nav")}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                Explorar
              </button>
              <button className={sheet === "res" ? "on" : ""} onClick={() => setSheet(sheet === "res" ? null : "res")}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 20V10M12 20V4M19 20v-7" /></svg>
                <span className="dock-sel">{selName}</span>
              </button>
              {sel && <button className="dock-x" title="Limpar seleção" onClick={() => selectTerritory(null)}>×</button>}
            </div>
          )}
          <div className="mode-ctl glass">
            <div className="seg">
              <button className={mode === "winner" ? "on" : ""} onClick={() => setMode("winner")}>Vencedor</button>
              <button className={mode === "party" ? "on" : ""} onClick={() => setMode("party")}>Por partido</button>
              <button className={mode === "turnout" ? "on" : ""} onClick={() => setMode("turnout")}>Participação</button>
            </div>
            {mode === "party" && (
              <select value={focusParty} onChange={(e) => setFocusParty(e.target.value)}>
                {el.parties.slice(0, 40).map((p) => (
                  <option key={p} value={p}>{partyLabel(p)}</option>
                ))}
              </select>
            )}
          </div>
          <Legend el={el} recs={recs} mode={mode} focusParty={focusParty} onParty={(p) => { setFocusParty(p); setMode("party"); }} />
          <Timeline
            list={tabElections}
            current={meta}
            onPick={pickElection}
            tab={tab}
            onRegion={(r) => { if (r !== meta?.type) openLast((m) => m.type === r); }}
          />
          {loading && <div className="loading glass">A carregar…</div>}
          {level === "freguesia" && el && !el.hasFreg && <div className="notice glass">Esta eleição não tem resultados por freguesia na fonte oficial.</div>}
          {level === "mundo" && el && Object.keys(el.pais).length === 0 && <div className="notice glass">Sem resultados por país para esta eleição na fonte oficial (só disponível a partir de 2009).</div>}
        </>
      )}

      {isMap && el && deps && (el.type === "AR" || el.type === "PE") && (
        <DeputadosPage
          el={el}
          circle={deps.circle}
          onCircle={(c) => {
            setDeps({ circle: c });
            if (c) { setLevel("distrito"); setSel({ level: "distrito", code: c }); setFocus(c); } else { setSel(null); setFocus(null); }
          }}
          onClose={() => setDeps(null)}
        />
      )}
      {tab === "NEXT" && <Upcoming index={index} />}
      {tab === "HIST" && <HistoryPage />}

      {isMap && hover && el && !mobile && (
        <div className="tooltip glass" style={{ left: hover.x + 16, top: hover.y + 16 }}>
          <div className="tt-name">{nameOf(level, hover.id)}</div>
          {level === "freguesia" && <div className="tt-sub">{concMeta.get(hover.id.slice(0, 4) + "00")?.name}</div>}
          {hoverRec && hoverWin ? (
            <>
              <div className="tt-row">
                <span className="dot" style={{ background: partyColor(el.parties[hoverWin.p]) }} />
                <b>{partyLabel(el.parties[hoverWin.p])}</b>
                <span>{fmtPct(hoverWin.share)}</span>
              </div>
              {hoverRec.r[1] && (
                <div className="tt-row muted">
                  <span className="dot" style={{ background: partyColor(el.parties[hoverRec.r[1][0]]) }} />
                  {partyLabel(el.parties[hoverRec.r[1][0]])}
                  <span>{fmtPct(hoverRec.r[1][1] / hoverRec.r.reduce((s, x) => s + x[1], 0))}</span>
                </div>
              )}
              <div className="tt-foot">Participação {fmtPct(turnout(hoverRec))}</div>
            </>
          ) : (
            <div className="tt-foot">Sem dados nesta eleição</div>
          )}
        </div>
      )}
    </div>
  );
}
