import { useEffect, useState } from "react";
import { DISTRICTS, regionOf, fmtDate, fmtInt, fmtPct, loadJSON, loadPhotosPR, photoKey, type Photo, turnout, validVotes, type Election, type ElectionMeta, type Level, type Rec } from "../lib/data";
import { partyColor, partyLabel, partyGroup, groupLabel, family, FAMILY_NAMES, COLORS } from "../lib/parties";
import { Avatar, Bars, Hemicycle } from "./Bits";
import { parentOf, type Sel } from "../App";

type Props = {
  open: boolean;
  onToggle: () => void;
  mobile?: boolean;
  el: Election;
  sel: Sel;
  rec?: Rec;
  nationalRec?: Rec;
  nameOf: (l: Level, c: string) => string;
  onSelect: (s: Sel, zoom?: boolean) => void;
  onParty: (p: string) => void;
  index: ElectionMeta[];
  onElection: (id: string) => void;
  level: Level;
  setLevel: (l: Level) => void;
  /** abre a lista de deputados (círculo = código do distrito, ou null para todos) */
  onDeputados?: (circle: string | null) => void;
};

type Hist = { elections: string[]; t: Record<string, Record<string, [string, number, number | null]>> };

const LEVEL_LABEL: Record<string, string> = { distrito: "Distrito", ilha: "Ilha", concelho: "Concelho", freguesia: "Freguesia", nuts3: "NUTS III", nuts2: "NUTS II", mundo: "País" };

export default function ResultsPanel(p: Props) {
  const { el, sel, nameOf } = p;
  const region = regionOf(el.type);
  const [hist, setHist] = useState<Hist | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [photos, setPhotos] = useState<Record<string, Photo> | null>(null);
  useEffect(() => {
    if (el.type === "PR" && !photos) loadPhotosPR().then(setPhotos);
  }, [el.type, photos]);
  const prPhotos = el.type === "PR" ? photos || {} : undefined;
  // presidentes de câmara (autárquicas 2013+)
  const [pres, setPres] = useState<{ year: number; pres: Record<string, [string, string | null, string]> } | null>(null);
  const [presPhotos, setPresPhotos] = useState<Record<string, Photo>>({});
  useEffect(() => {
    if (el.type !== "AL" || el.year < 2013) return;
    if (pres?.year !== el.year) loadJSON(`autarcas/AL-${el.year}.json`).then(setPres).catch(() => setPres(null));
    if (!Object.keys(presPhotos).length) loadJSON<Record<string, Photo>>("autarcas/fotos.json").then(setPresPhotos).catch(() => {});
  }, [el.type, el.year]);
  const mayor = el.type === "AL" && sel?.level === "concelho" && pres?.year === el.year ? pres.pres[sel.code] : undefined;
  const mayorPhoto = mayor?.[1] ? presPhotos[mayor[1]] : undefined;
  useEffect(() => { loadJSON<Hist>("history.json").then(setHist); }, []);
  // histórico das freguesias: um ficheiro por concelho, só quando é preciso
  const fregConc = sel?.level === "freguesia" ? sel.code.slice(0, 4) : null;
  const [fregHist, setFregHist] = useState<{ conc: string; t: Hist["t"] } | null>(null);
  useEffect(() => {
    if (!fregConc || fregHist?.conc === fregConc) return;
    loadJSON<{ t: Hist["t"] }>(`hist_freg/${fregConc}.json`).then((d) => setFregHist({ conc: fregConc, t: d.t })).catch(() => {});
  }, [fregConc]);
  useEffect(() => setShowAll(false), [sel, el.id]);

  const rec = sel ? p.rec : p.nationalRec;
  const title = sel ? nameOf(sel.level, sel.code) : region ? region.full : el.total ? "Portugal (total, incl. estrangeiro)" : "Portugal";

  // breadcrumb
  const crumbs: { level: Level; code: string; name: string }[] = [];
  if (sel) {
    let c: { level: Level; code: string } | null = parentOf(sel.level, sel.code, el.type);
    while (c) {
      crumbs.unshift({ ...c, name: c.level === "distrito" ? DISTRICTS[c.code] || c.code : nameOf(c.level, c.code) });
      c = parentOf(c.level, c.code, el.type);
    }
  }

  const tot = rec ? validVotes(rec) + (rec.b || 0) + (rec.u || 0) : 0;
  let seats = rec?.m && rec.m.length ? rec.m : null;
  let seatParties = el.parties;
  let seatLabel = (l: string) => partyLabel(l);
  // muitas listas/coligações (autárquicas): agrupar por família política
  if (seats && seats.length > 12) {
    const fams = new Map<string, number>();
    for (const [pi, n] of seats) { const f = family(el.parties[pi]); fams.set(f, (fams.get(f) || 0) + n); }
    seatParties = [...fams.keys()];
    seats = seatParties.map((f, i) => [i, fams.get(f)!] as [number, number]);
    seatParties = seatParties.map((f) => "__" + f);
    seatLabel = (l: string) => FAMILY_NAMES[l.slice(2)] || l;
  } else if (seats) {
    // juntar listas da mesma coligação (ex.: AD e AD+PPM nos Açores)
    const g = new Map<string, number>();
    for (const [pi, n] of seats) { const k = partyGroup(el.parties[pi]); g.set(k, (g.get(k) || 0) + n); }
    if (g.size < seats.length) {
      seatParties = [...g.keys()];
      seats = seatParties.map((k, i) => [i, g.get(k)!] as [number, number]);
      seatLabel = (l: string) => groupLabel(l);
    }
  }
  const sColor = (l: string) => (l.startsWith("__") ? (COLORS as any)[l.slice(2)] || COLORS.OTHER : partyColor(l));
  const showHemi = seats && (el.type !== "AL" || el.body !== "AF" || !sel);

  // evolução (mesmo tipo e órgão)
  const histKey = !sel ? "PT" : sel.level === "distrito" || sel.level === "ilha" || sel.level === "concelho" || sel.level === "freguesia" ? sel.code : null;
  const histT = sel?.level === "freguesia" ? (fregHist?.conc === fregConc ? fregHist.t : null) : hist?.t;
  const sameKind = p.index.filter((m) => m.type === el.type && (m.body || "") === (el.body || "") && (!m.round || m.round === 1 || el.type !== "PR" || true));
  const evo = hist && histT && histKey && histT[histKey]
    ? sameKind.map((m) => {
        const k = hist.elections.indexOf(m.id);
        const w = histT[histKey][String(k)];
        return { m, w };
      }).filter((x) => x.w)
    : [];

  return (
    <aside className={"panel res glass" + (p.mobile ? " sheet" : p.open ? "" : " collapsed")}>
      <button className="panel-toggle" onClick={p.onToggle} title={p.mobile ? "Fechar" : p.open ? "Recolher" : "Expandir"}>{p.mobile ? "×" : p.open ? "›" : "‹"}</button>
      {p.open && (
        <div className="res-inner">
          <div className="crumbs">
            <button className="link" onClick={() => p.onSelect(null)}>{region ? region.name : "Portugal"}</button>
            {crumbs.map((c) => (
              <span key={c.code}>
                <span className="sep">›</span>
                <button className="link" onClick={() => p.onSelect({ level: c.level, code: c.code })}>{c.name}</button>
              </span>
            ))}
          </div>
          <div className="res-title">
            {sel && <span className="kind">{LEVEL_LABEL[sel.level]}</span>}
            <h2>{title}</h2>
            <div className="res-sub">
              {el.name}{el.bodyName ? ` · ${el.bodyName}` : ""} · {fmtDate(el.date)}
            </div>
            {el.note && !(region && sel) && <div className="res-note">{el.note}</div>}
          </div>

          {rec ? (
            <>
              <div className="kpis">
                <div className="kpi"><span>Participação</span><b>{fmtPct(turnout(rec))}</b></div>
                <div className="kpi"><span>Inscritos</span><b>{fmtInt(rec.i)}</b></div>
                <div className="kpi"><span>Votantes</span><b>{fmtInt(rec.v)}</b></div>
                <div className="kpi"><span>Brancos · Nulos</span><b>{fmtPct((rec.b || 0) / (tot || 1))} · {fmtPct((rec.u || 0) / (tot || 1))}</b></div>
              </div>
              <div className="turnout-bar">
                <div style={{ width: fmtPct(turnout(rec) || 0, 2).replace(",", ".") }} />
              </div>

              {mayor && (
                <div className="card mayor" style={{ ["--c" as any]: partyColor(mayor[2]) }}>
                  <Avatar label={mayor[0]} photo={mayorPhoto} size={76} />
                  <div className="mayor-txt">
                    <span className="mayor-k">Presidente da Câmara eleito</span>
                    <b className="mayor-n">{mayor[0]}</b>
                    <span className="mayor-p"><i style={{ background: partyColor(mayor[2]) }} />{partyLabel(mayor[2])}</span>
                    <span className="muted small">
                      {mayor[1] && <><a href={`https://pt.wikipedia.org/wiki/${encodeURIComponent(mayor[1].replace(/ /g, "_"))}`} target="_blank" rel="noreferrer">Wikipédia</a> · </>}
                      {mayorPhoto ? <a href={mayorPhoto.source} target="_blank" rel="noreferrer" title={mayorPhoto.author}>foto {mayorPhoto.license}</a> : "1.º da lista mais votada"}
                    </span>
                  </div>
                </div>
              )}
              {el.type === "PE" && p.onDeputados && !sel && (
                <button className="btn btn-wide" onClick={() => p.onDeputados!(null)}>Ver os eurodeputados eleitos →</button>
              )}
              {showHemi && seats && (
                <div className="card">
                  <div className="card-h">{el.type === "AL" ? (seatParties !== el.parties ? "Mandatos por família política" : "Mandatos") : el.type === "PE" ? "Eurodeputados" : "Deputados eleitos"}</div>
                  <Hemicycle seats={seats} parties={seatParties} color={sColor} />
                  <div className="seat-legend">
                    {[...seats].sort((a, b) => b[1] - a[1]).map(([pi, n]) => (
                      <span key={pi}><i style={{ background: sColor(seatParties[pi]) }} />{seatLabel(seatParties[pi])} <b>{n}</b></span>
                    ))}
                  </div>
                  {el.type === "AR" && p.onDeputados && (!sel || sel.level === "distrito") && (
                    <button className="btn btn-wide" onClick={() => p.onDeputados!(sel ? sel.code : null)}>
                      Ver {sel ? `os ${seats.reduce((s, x) => s + x[1], 0)} deputados eleitos` : "deputados eleitos"} →
                    </button>
                  )}

                </div>
              )}

              <div className="card">
                <div className="card-h">
                  {el.type === "PR" ? "Candidatos" : "Votação"}
                  <span className="muted small">% dos votos expressos</span>
                </div>
                <Bars rec={rec} parties={el.parties} max={showAll ? 999 : 8} onParty={p.onParty} photos={prPhotos} />
                {rec.r.length > 8 && (
                  <button className="link more" onClick={() => setShowAll(!showAll)}>{showAll ? "Mostrar menos" : `Mostrar todas as ${rec.r.length} listas`}</button>
                )}
              </div>

              {sel && (sel.level === "distrito" || sel.level === "ilha" || sel.level === "concelho") && (
                <div className="drill">
                  {(sel.level === "distrito" || (sel.level === "ilha" && Object.keys(el.concelho).length > 0)) && p.level !== "concelho" && <button className="btn" onClick={() => p.setLevel("concelho")}>Ver concelhos</button>}
                  {sel.level === "concelho" && el.hasFreg && <button className="btn" onClick={() => p.setLevel("freguesia")}>Ver freguesias deste concelho</button>}
                </div>
              )}
            </>
          ) : (
            <div className="empty">Sem resultados para este território nesta eleição.</div>
          )}

          {evo.length > 1 && (
            <div className="card">
              <div className="card-h">Evolução · vencedor em cada eleição</div>
              <div className="evo">
                {evo.map(({ m, w }) => (
                  <button
                    key={m.id}
                    className={"evo-cell" + (m.id === el.id ? " cur" : "")}
                    style={{ background: partyColor(w![0]) }}
                    title={`${m.name}: ${partyLabel(w![0])} ${fmtPct(w![1])}`}
                    onClick={() => p.onElection(m.id)}
                  >
                    <span>{String(m.year).slice(2)}{m.round === 2 ? "²" : ""}</span>
                  </button>
                ))}
              </div>
              <div className="evo-spark">
                <svg viewBox={`0 0 ${evo.length * 20} 40`} preserveAspectRatio="none">
                  <polyline
                    fill="none"
                    stroke="#5EEAD4"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                    points={evo.map(({ w }, i) => `${i * 20 + 10},${40 - (w![2] || 0) * 40}`).join(" ")}
                  />
                </svg>
                <span className="muted small">Participação ao longo do tempo</span>
              </div>
              {sel?.level === "freguesia" && sameKind.length > 0 && evo[0].m.year > sameKind[0].year && (
                <div className="muted small evo-note">Com estes limites desde {evo[0].m.year} (reorganização das freguesias).</div>
              )}
            </div>
          )}

          <div className="source muted small">
            Fonte: {region && !el.hasFreg ? "Comissão Nacional de Eleições (mapa oficial, Diário da República)." : "SGMAI — Administração Eleitoral (resultados oficiais)."}{el.type === "AR" && el.year <= 1991 && " Emigração: Comissão Nacional de Eleições (mapa oficial)."} Geometrias: DGT — CAOP.
            {prPhotos && (
              <details className="credits">
                <summary>Fotos: Wikimedia Commons (créditos)</summary>
                {el.parties.map((c) => prPhotos[photoKey(c)] && (
                  <div key={c}>
                    {partyLabel(c)}: <a href={prPhotos[photoKey(c)].source} target="_blank" rel="noreferrer">{prPhotos[photoKey(c)].author || "autor na Commons"}</a> · {prPhotos[photoKey(c)].license}
                  </div>
                ))}
              </details>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
