import { useEffect, useMemo, useState } from "react";
import { geoPath } from "d3-geo";
// @ts-ignore
import { geoConicConformalPortugal } from "d3-composite-projections";
import { DISTRICTS, fmtDate, fmtInt, fmtPct, loadBaseGeo, loadJSON, type BaseGeo } from "../lib/data";
import { shade } from "../lib/parties";

type Row = { name: string; party: string; votes: number | null; seats: number | null; pct: number | null };
type HEl = { id: string; type: "PR" | "AR"; year: number; date: string; name: string; regime: string; rows: Row[]; turnout?: string; electorate?: number; source: string; districts?: Record<string, number[]> };

const PALETTE = ["#C9A227", "#C2410C", "#2F9E8F", "#7E6BC4", "#3FA9F5", "#B4134B", "#8CC63E", "#8B95A7", "#E57399", "#4F7C8A"];
const FIXED: Record<string, string> = {
  "União Nacional": "#5B6B8C", "Acção Nacional Popular": "#5B6B8C", "Américo Tomás": "#5B6B8C", "Óscar Carmona": "#5B6B8C",
  "Humberto Delgado": "#CC0033", "Partido Democrático": "#C2410C", "Partido Republicano Português": "#C2410C",
  "Causa Monárquica": "#1E3A8A", "Partido Evolucionista": "#2F9E8F", "União Republicana": "#7E6BC4",
  "Partido Republicano Liberal": "#3FA9F5", "Partido Republicano Nacionalista": "#3FA9F5", "Partido Socialista Português": "#F0619A",
  "Centro Católico Português": "#C9A227", "CDE — Comissão Democrática Eleitoral": "#E3262E",
};
const col = (n: string, i: number) => FIXED[n] || PALETTE[i % PALETTE.length];

const REGIMES = [
  { name: "Monarquia Constitucional", span: "1820 – 1910", text: "Sufrágio censitário e masculino, rotativismo entre Regeneradores e Progressistas. Resultados apenas de nível nacional e muitas vezes incompletos." },
  { name: "Primeira República", span: "1910 – 1926", text: "Sufrágio masculino restrito (alfabetizados e chefes de família). Domínio do Partido Democrático de Afonso Costa; forte instabilidade governativa." },
  { name: "Ditadura Nacional / Estado Novo", span: "1926 – 1974", text: "Eleições não livres: lista única da União Nacional, censura, PIDE e recenseamento manipulado. A oposição concorreu pontualmente (1945, 1949, 1958, 1969) e desistiu muitas vezes antes da votação." },
];

export default function HistoryPage() {
  const [data, setData] = useState<HEl[]>([]);
  const [geo, setGeo] = useState<BaseGeo | null>(null);
  const [cur, setCur] = useState<string>("");
  useEffect(() => {
    loadJSON<HEl[]>("historico.json").then((d) => { setData(d); setCur(d.find((x) => x.districts)?.id || d[d.length - 1]?.id); });
    loadBaseGeo().then(setGeo);
  }, []);
  const e = data.find((x) => x.id === cur);

  const map = useMemo(() => {
    if (!e?.districts || !geo) return null;
    const p = geoConicConformalPortugal().fitSize([340, 380], geo.distritos as any);
    const path = geoPath(p);
    return geo.distritos.features.map((f) => {
      const v = e.districts![f.properties.id];
      let fill = "#1a2130", tip = DISTRICTS[f.properties.id];
      if (v && v.length) {
        const tot = v.reduce((a, b) => a + b, 0) || 1;
        const wi = v.indexOf(Math.max(...v));
        fill = shade(col(e.rows[wi].name, wi), 0.35 + 0.65 * Math.min(1, (v[wi] / tot - 0.45) / 0.5));
        tip += ` — ${e.rows[wi].name} ${fmtPct(v[wi] / tot)} · ${e.rows.map((r, i) => `${r.name.split(" ").slice(-1)[0]} ${fmtPct(v[i] / tot)}`).join(" · ")}`;
      }
      return { id: f.properties.id, d: path(f as any) || "", fill, tip };
    });
  }, [e, geo]);

  return (
    <div className="page">
      <div className="page-inner">
        <div className="hero glass">
          <div className="hero-k">Antes do 25 de Abril</div>
          <h1>Eleições em Portugal, 1820 – 1973</h1>
          <p className="muted">
            Antes de 1974 não houve eleições livres com sufrágio universal. Os dados disponíveis são escassos e, na maioria dos
            casos, apenas de nível nacional (mandatos). Para o Estado Novo, os números oficiais refletem eleições manipuladas.
          </p>
        </div>
        <div className="regimes">
          {REGIMES.map((r) => (
            <div className="glass regime" key={r.name}>
              <div className="regime-span">{r.span}</div>
              <h3>{r.name}</h3>
              <p className="muted small">{r.text}</p>
              <div className="regime-els">
                {data.filter((x) => x.regime === r.name).map((x) => (
                  <button key={x.id} className={"chip" + (x.id === cur ? " on" : "")} onClick={() => setCur(x.id)}>
                    {x.type === "PR" ? "PR" : "Leg."} {x.year}
                  </button>
                ))}
                {data.filter((x) => x.regime === r.name).length === 0 && <span className="muted small">Sem dados estruturados recolhidos.</span>}
              </div>
            </div>
          ))}
        </div>
        {e && (
          <div className="hist-detail glass">
            <div className="hist-l">
              <div className="kind">{e.regime}</div>
              <h2>{e.name}</h2>
              <div className="res-sub">{fmtDate(e.date)}{e.turnout ? ` · participação ${e.turnout}` : ""}{e.electorate ? ` · ${fmtInt(e.electorate)} inscritos` : ""}</div>
              <div className="bars">
                {e.rows.map((r, i) => {
                  const max = Math.max(...e.rows.map((x) => (x.pct ?? (x.seats || 0) / Math.max(1, e.rows.reduce((s, y) => s + (y.seats || 0), 0)))));
                  const val = r.pct ?? (r.seats || 0) / Math.max(1, e.rows.reduce((s, y) => s + (y.seats || 0), 0));
                  return (
                    <div className={"bar-row" + (i === 0 ? " lead" : "")} key={i}>
                      <div className="bar-head">
                        <span className="bar-name"><span className="dot" style={{ background: col(r.name, i) }} />{r.name}{r.party && r.party !== r.name ? <span className="muted small"> · {r.party}</span> : null}</span>
                        <span className="bar-val">
                          {r.seats != null && <span className="seat-chip">{r.seats} lug.</span>}
                          <b>{r.pct != null ? fmtPct(r.pct) : r.votes != null ? fmtInt(r.votes) : ""}</b>
                        </span>
                      </div>
                      <div className="bar-track"><div className="bar-fill" style={{ width: `${(val / (max || 1)) * 100}%`, background: col(r.name, i) }} /></div>
                      {r.votes != null && <div className="bar-sub">{fmtInt(r.votes)} {e.type === "PR" && e.year === 1918 ? "votos no Congresso" : "votos"}</div>}
                    </div>
                  );
                })}
              </div>
              <a className="muted small" href={e.source} target="_blank" rel="noreferrer">Fonte: Wikipédia ↗</a>
            </div>
            {map && (
              <div className="hist-map">
                <div className="card-h">Resultados oficiais por distrito</div>
                <svg viewBox="0 0 340 380" width="100%">
                  {map.map((m) => <path key={m.id} d={m.d} fill={m.fill} stroke="#0b0f17" strokeWidth={0.6}><title>{m.tip}</title></path>)}
                </svg>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
