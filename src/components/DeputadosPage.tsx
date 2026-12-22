import { useEffect, useMemo, useState } from "react";
import { DISTRICTS, fmtDate, loadJSON, norm, type Election } from "../lib/data";
import { partyColor } from "../lib/parties";

/** [id parlamento, nome parlamentar, nome completo, círculo, grupo parlamentar, estado] */
type Dep = [number, string, string, string, string, number];
type DepFile = { election: string; leg: string; legAntiga: string; inicio: string; circulos: Record<string, string>; deps: Dep[]; kind?: "PE" };

const LEG_NAME = (f: DepFile) => (f.kind === "PE" ? f.leg : f.leg === "Cons" ? "Assembleia Constituinte" : `${f.leg} Legislatura`);
const CIRC_EXTRA: Record<string, string> = { "800000": "Europa", "900000": "Fora da Europa", "600000": "Emigração", "700000": "Macau", "710000": "Moçambique" };
const circName = (f: DepFile, c: string) => DISTRICTS[c] || CIRC_EXTRA[c] || f.circulos[c] || c;
const STATUS: Record<number, string> = { 1: "Mandato suspenso no início (ex.: membro do Governo)", 2: "Renunciou ou desistiu no início", 3: "Sem registo de ter ocupado o lugar no início" };
// nomes dos grupos parlamentares mais comuns
const GP_NAME: Record<string, string> = { PCP: "PCP (CDU)", PEV: "PEV (CDU)", "CDS-PP": "CDS-PP", L: "Livre", CH: "Chega", "PPD/PSD.CDS-PP": "Força Portugal (PSD/CDS)", AD: "AD (PSD/CDS)" };

let fotosP: Promise<Set<number>> | null = null;
const loadFotos = () => (fotosP ||= loadJSON<number[]>("deputados/fotos.json").then((a) => new Set(a)).catch(() => new Set<number>()));

type Props = { el: Election; circle: string | null; onCircle: (c: string | null) => void; onClose: () => void };

export default function DeputadosPage({ el, circle, onCircle, onClose }: Props) {
  const [data, setData] = useState<DepFile | null | undefined>(undefined);
  const [fotos, setFotos] = useState<Set<number>>(new Set());
  const [party, setParty] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    setData(undefined);
    setParty(null);
    loadJSON<DepFile>(`deputados/${el.id}.json`).then(setData).catch(() => setData(null));
    loadFotos().then(setFotos);
  }, [el.id]);

  const inCircle = useMemo(() => (data ? data.deps.filter((d) => !circle || d[3] === circle) : []), [data, circle]);
  const parties = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of inCircle) m.set(d[4], (m.get(d[4]) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [inCircle]);
  const shown = useMemo(() => {
    const nq = norm(q);
    return inCircle
      .filter((d) => !party || d[4] === party)
      .filter((d) => !nq || norm(d[1] + " " + d[2]).includes(nq))
      .sort((a, b) => (a[4] === b[4] ? a[1].localeCompare(b[1], "pt") : (parties.findIndex((p) => p[0] === a[4]) - parties.findIndex((p) => p[0] === b[4]))));
  }, [inCircle, party, q, parties]);
  const pe = data?.kind === "PE";
  const photoUrl = (id: number) => (pe ? `https://www.europarl.europa.eu/mepphoto/${id}.jpg` : fotos.has(id) ? `${import.meta.env.BASE_URL}img/dep/${id}.webp` : null);
  const profileUrl = (id: number) => (id < 0 ? undefined : pe ? `https://www.europarl.europa.eu/meps/pt/${id}` : `https://www.parlamento.pt/DeputadoGP/Paginas/Biografia.aspx?BID=${id}`);
  const circles = useMemo(() => (data ? Object.keys(data.circulos).sort((a, b) => circName(data, a).localeCompare(circName(data, b), "pt")) : []), [data]);

  return (
    <div className="page deps-page">
      <div className="page-inner">
        <div className="glass deps-head">
          <div>
            <div className="hero-k">{pe ? "Eurodeputados eleitos" : "Deputados eleitos"}</div>
            <h1>{circle && data ? circName(data, circle) : "Portugal"}</h1>
            <div className="muted">
              {el.name} · {fmtDate(el.date)}
              {data && <> · {LEG_NAME(data)} (início a {fmtDate(data.inicio)})</>}
            </div>
          </div>
          <button className="btn" onClick={onClose}>← Voltar ao mapa</button>
        </div>

        {data === undefined && <div className="glass box muted">A carregar…</div>}
        {data === null && <div className="glass box muted">Não há lista de deputados para esta eleição.</div>}
        {data && (
          <>
            <div className="glass deps-filters">
              <div className="search">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar deputado…" />
                {q && <button className="clear" onClick={() => setQ("")}>×</button>}
              </div>
              {!pe && <select value={circle || ""} onChange={(e) => onCircle(e.target.value || null)}>
                <option value="">Todos os círculos ({data.deps.length})</option>
                {circles.map((c) => (
                  <option key={c} value={c}>{circName(data, c)} ({data.deps.filter((d) => d[3] === c).length})</option>
                ))}
              </select>}
              <div className="levels deps-parties">
                <button className={"chip" + (!party ? " on" : "")} onClick={() => setParty(null)}>Todos <b>{inCircle.length}</b></button>
                {parties.map(([g, n]) => (
                  <button key={g} className={"chip" + (party === g ? " on" : "")} onClick={() => setParty(party === g ? null : g)}>
                    <i className="chip-dot" style={{ background: partyColor(g) }} />
                    {GP_NAME[g] || g} <b>{n}</b>
                  </button>
                ))}
              </div>
            </div>

            <div className="deps-grid">
              {shown.map((d) => (
                <a key={d[0]} className="dep-card glass" href={profileUrl(d[0])} target="_blank" rel="noreferrer" title={d[0] < 0 ? "Sem biografia no site do Parlamento" : pe ? "Perfil no site do Parlamento Europeu" : "Biografia no site do Parlamento"} style={{ ["--c" as any]: partyColor(d[4]) }}>
                  <div className="dep-photo">
                    {photoUrl(d[0]) ? (
                      <img src={photoUrl(d[0])!} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
                    ) : (
                      <span>{d[1].split(" ").filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join("")}</span>
                    )}
                  </div>
                  <div className="dep-info">
                    <div className="dep-name">{d[1]}</div>
                    {d[2] && d[2] !== d[1] && <div className="dep-full">{d[2]}</div>}
                    <div className="dep-meta">
                      <span className="dep-party">{GP_NAME[d[4]] || d[4] || "—"}</span>
                      {!pe && <span className="muted">{circName(data, d[3])}</span>}
                    </div>
                    {STATUS[d[5]] && <div className="dep-status">{STATUS[d[5]]}</div>}
                  </div>
                </a>
              ))}
            </div>
            {shown.length === 0 && <div className="glass box muted">Nenhum deputado corresponde aos filtros.</div>}
            {pe ? (
              <div className="muted small deps-note">
                Fonte: Parlamento Europeu — dados abertos (data.europarl.europa.eu); fotografias © União Europeia – Fonte: PE.
                Mostram-se os eurodeputados eleitos por Portugal no início do mandato (não os substitutos que entraram depois),
                com o partido nacional a que pertenciam nessa altura.
              </div>
            ) : (
            <div className="muted small deps-note">
              Fonte: Assembleia da República — dados abertos ("Informação base" de cada legislatura); fotografias do site do Parlamento.
              Mostram-se os deputados eleitos no início da legislatura (não os substitutos que entraram depois).
              {el.year <= 1991 && <> De 1975 a 1991, a lista de eleitos é a relação oficial da Comissão Nacional de Eleições, publicada
              no jornal oficial; alguns eleitos, muitos deles membros do Governo, não chegaram a ocupar o lugar no início.</>}
            </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
