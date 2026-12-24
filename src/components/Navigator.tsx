import { useEffect, useMemo, useRef, useState } from "react";
import { DISTRICTS, ISLANDS, regionOf, regionLevels, type RegionType, LEVEL_NAMES, fmtPct, loadFregGeo, fregGeoFor, norm, winner, type Election, type Geo, type Level, type Rec } from "../lib/data";
import { groupLabel, partyColor } from "../lib/parties";
import { countryIso } from "../lib/countries";
import type { Sel } from "../App";

type Props = {
  open: boolean;
  onToggle: () => void;
  mobile?: boolean;
  el: Election;
  level: Level;
  setLevel: (l: Level) => void;
  recs: Record<string, Rec>;
  nameOf: (l: Level, c: string) => string;
  sel: Sel;
  onSelect: (s: Sel, zoom?: boolean) => void;
  concMeta: Map<string, { name: string; n3: string; n2: string; d: string }>;
  fregGeo: Geo | null;
  freg: Record<string, Rec> | null;
  loadingFreg: boolean;
};

const LEVELS: Level[] = ["distrito", "concelho", "freguesia", "nuts3", "nuts2", "mundo"];

type Hit = { level: Level; code: string; name: string; ctx: string };

export default function Navigator(p: Props) {
  const { el, level, recs, nameOf, sel, onSelect, concMeta } = p;
  const region = regionOf(el.type);
  const levels = useMemo(() => (regionOf(el.type) ? regionLevels(el.type as RegionType, Object.keys(el.concelho).length, el.hasFreg) : LEVELS), [el]);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"name" | "share" | "votes">("votes");
  const rowsRef = useRef<HTMLDivElement>(null);
  // ao selecionar (ex.: clique no mapa), a lista salta para o território
  useEffect(() => {
    const t = setTimeout(() => {
      const a = rowsRef.current?.querySelector(".row.active") as HTMLElement | null;
      if (a && rowsRef.current) rowsRef.current.scrollTo({ top: a.offsetTop - rowsRef.current.clientHeight / 2 + a.clientHeight / 2, behavior: "smooth" });
    }, 50);
    return () => clearTimeout(t);
  }, [sel?.code, level]);
  const [searchFreg, setSearchFreg] = useState<Geo | null>(null);
  const [onlyParent, setOnlyParent] = useState(true);

  useEffect(() => {
    if (q.length >= 2 && !searchFreg) loadFregGeo(fregGeoFor(el.date)).then(setSearchFreg);
  }, [q, el.date, searchFreg]);
  useEffect(() => setSearchFreg(null), [el.date]);

  const hits: Hit[] = useMemo(() => {
    if (q.trim().length < 2) return [];
    const nq = norm(q.trim());
    const out: Hit[] = [];
    // nas regionais só se procura dentro da região
    const inRegion = (c: string) => !region || c[0] === region.prefix;
    if (region?.levels.includes("ilha")) {
      for (const [c, n] of Object.entries(ISLANDS)) if (norm(n).includes(nq)) out.push({ level: "ilha", code: c, name: n, ctx: "Ilha" });
    }
    if (!region) for (const [c, n] of Object.entries(DISTRICTS)) if (norm(n).includes(nq)) out.push({ level: "distrito", code: c, name: n, ctx: "Distrito / Região" });
    concMeta.forEach((m, c) => {
      if (inRegion(c) && levels.includes("concelho") && norm(m.name).includes(nq)) out.push({ level: "concelho", code: c, name: m.name, ctx: "Concelho · " + (DISTRICTS[m.d] || "") });
    });
    const fg = searchFreg || p.fregGeo;
    fg?.features.forEach((f) => {
      if (inRegion(f.properties.id || "") && levels.includes("freguesia") && norm(f.properties.name || "").includes(nq))
        out.push({ level: "freguesia", code: f.properties.id, name: f.properties.name, ctx: "Freguesia · " + (concMeta.get(f.properties.id.slice(0, 4) + "00")?.name || "") });
    });
    for (const [c, r] of Object.entries(el.pais)) {
      const iso = countryIso(r.n);
      if (iso && norm(r.n).includes(nq)) out.push({ level: "mundo", code: iso, name: r.n, ctx: "Emigração · país" });
      void c;
    }
    const starts = (h: Hit) => (norm(h.name).startsWith(nq) ? 0 : 1);
    return out.sort((a, b) => starts(a) - starts(b) || a.name.length - b.name.length).slice(0, 30);
  }, [q, concMeta, searchFreg, p.fregGeo, el.pais, region, levels]);

  // filtro pelo "pai" selecionado
  const parentFilter = useMemo(() => {
    if (!sel || !onlyParent) return null;
    if ((level === "concelho" || level === "freguesia") && sel.level === "ilha") return (c: string) => c.startsWith(sel.code.slice(0, 2));
    if (level === "concelho" && sel.level === "distrito") return (c: string) => {
      const d = c[0] === "3" ? "300000" : c[0] === "4" ? "400000" : c.slice(0, 2) + "0000";
      return d === sel.code;
    };
    if (level === "freguesia" && (sel.level === "concelho" || sel.level === "freguesia")) {
      const pc = sel.code.slice(0, 4);
      return (c: string) => c.startsWith(pc);
    }
    if (level === "freguesia" && sel.level === "distrito") {
      const d = sel.code;
      return (c: string) => (d === "300000" ? c[0] === "3" : d === "400000" ? c[0] === "4" : c.startsWith(d.slice(0, 2)));
    }
    return null;
  }, [sel, level, onlyParent]);

  const rows = useMemo(() => {
    const list = Object.entries(recs)
      .filter(([c]) => !parentFilter || parentFilter(c))
      .map(([c, r]) => {
        const w = winner(r);
        return { code: c, name: level === "mundo" ? r.n : nameOf(level, c), r, w, votes: r.v || r.i };
      });
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "pt"));
    else if (sort === "share") list.sort((a, b) => (b.w?.share || 0) - (a.w?.share || 0));
    else list.sort((a, b) => (b.votes || 0) - (a.votes || 0));
    return list;
  }, [recs, parentFilter, nameOf, level, sort]);

  const parentName = sel && parentFilter ? nameOf(sel.level === "freguesia" ? "concelho" : sel.level, sel.level === "freguesia" ? sel.code.slice(0, 4) + "00" : sel.code) : null;

  return (
    <aside className={"panel nav glass" + (p.mobile ? " sheet" : p.open ? "" : " collapsed")}>
      <button className="panel-toggle" onClick={p.onToggle} title={p.mobile ? "Fechar" : p.open ? "Recolher" : "Expandir"}>{p.mobile ? "×" : p.open ? "‹" : "›"}</button>
      {p.open && (
        <>
          <div className="search">
            <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={region ? (levels.length > 2 ? "" : "Pesquisar ") + levels.join(", ").replace(/^./, (c) => (levels.length > 2 ? c.toUpperCase() : c)) + "…" : "Pesquisar concelho, freguesia, país…"} />
            {q && <button className="clear" onClick={() => setQ("")}>×</button>}
          </div>
          {hits.length > 0 ? (
            <div className="hits">
              {hits.map((h) => (
                <button key={h.level + h.code} className="hit" onClick={() => { onSelect({ level: h.level, code: h.code }); setQ(""); }}>
                  <span className="hit-name">{h.name}</span>
                  <span className="hit-ctx">{h.ctx}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="levels">
                {levels.map((l) => (
                  <button key={l} className={"chip" + (level === l ? " on" : "")} onClick={() => p.setLevel(l)}>{LEVEL_NAMES[l]}</button>
                ))}
              </div>
              <div className="list-head">
                <span>
                  {rows.length} {level === "mundo" ? "países / regiões" : LEVEL_NAMES[level].toLowerCase()}
                  {parentName && (
                    <> em <b>{parentName}</b> <button className="link" onClick={() => setOnlyParent(false)}>ver todos</button></>
                  )}
                  {!onlyParent && sel && <button className="link" onClick={() => setOnlyParent(true)}>filtrar</button>}
                </span>
                <select value={sort} onChange={(e) => setSort(e.target.value as any)}>
                  <option value="votes">Maior eleitorado</option>
                  <option value="share">Vitória mais forte</option>
                  <option value="name">Nome</option>
                </select>
              </div>
              {p.loadingFreg && <div className="muted pad">A carregar freguesias…</div>}
              <div className="rows" ref={rowsRef}>
                {rows.slice(0, 600).map((r) => {
                  const lab = r.w ? el.parties[r.w.p] : "";
                  const active = sel && sel.level === level && sel.code === r.code;
                  return (
                    <button key={r.code} className={"row" + (active ? " active" : "")} onClick={() => onSelect({ level, code: r.code })}>
                      <span className="row-bar" style={{ background: lab ? partyColor(lab) : "#333" }} />
                      <span className="row-name">{r.name}</span>
                      <span className="row-win">{lab ? groupLabel(lab) : "—"}</span>
                      <span className="row-pct">{r.w ? fmtPct(r.w.share, 0) : ""}</span>
                    </button>
                  );
                })}
                {rows.length > 600 && <div className="muted pad">… use a pesquisa para encontrar mais</div>}
              </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
