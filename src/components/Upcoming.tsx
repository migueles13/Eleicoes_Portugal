import { useEffect, useState } from "react";
import type { ElectionMeta } from "../lib/data";
import { fmtDate } from "../lib/data";

// Fonte: CNE — Calendário eleitoral (datas previstas pela duração normal dos mandatos)
// https://www.cne.pt/content/calendario  (consultado em dezembro de 2026)
type Up = { type: string; title: string; when: string; approx: string; mandate: string; last?: string; desc: string };

const UPCOMING: Up[] = [
  { type: "CCP", title: "Conselho das Comunidades Portuguesas", when: "2027-11-15", approx: "novembro de 2027", mandate: "4 anos", desc: "Órgão consultivo eleito pelos portugueses residentes no estrangeiro." },
  { type: "ALRAA", title: "Regionais dos Açores", when: "2028-10-01", approx: "setembro/outubro de 2028", mandate: "4 anos", last: "ALRAA-2024", desc: "Assembleia Legislativa da Região Autónoma dos Açores." },
  { type: "PE", title: "Europeias", when: "2029-06-01", approx: "maio/junho de 2029", mandate: "5 anos", last: "PE-2024", desc: "Eleição dos 21 deputados portugueses ao Parlamento Europeu." },
  { type: "ALRAM", title: "Regionais da Madeira", when: "2029-09-30", approx: "setembro/outubro de 2029", mandate: "4 anos", last: "ALRAM-2025", desc: "Assembleia Legislativa da Região Autónoma da Madeira." },
  { type: "AR", title: "Legislativas", when: "2029-10-01", approx: "setembro/outubro de 2029", mandate: "4 anos", last: "AR-2025", desc: "Eleição dos 230 deputados à Assembleia da República." },
  { type: "AL", title: "Autárquicas", when: "2029-10-02", approx: "setembro/outubro de 2029", mandate: "4 anos", last: "AL-2025-CM", desc: "Câmaras municipais, assembleias municipais e assembleias de freguesia." },
  { type: "PR", title: "Presidenciais", when: "2031-01-15", approx: "janeiro de 2031", mandate: "5 anos", last: "PR-2026-2", desc: "Eleição do Presidente da República." },
];

const INTERCALARES = [
  "A.F. de Paçô (Arcos de Valdevez, Viana do Castelo)",
  "A.F. de Ferreira do Alentejo (Ferreira do Alentejo, Beja)",
  "A.F. de Rapoula do Côa (Sabugal, Guarda)",
];

const TYPE_COLOR: Record<string, string> = { AR: "#F68A21", PR: "#F0619A", PE: "#3FA9F5", AL: "#8CC63E", ALRAA: "#1BA39C", ALRAM: "#B4134B", CCP: "#A78BFA" };

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000 * 60); return () => clearInterval(t); }, []);
  return now;
}

export default function Upcoming({ index }: { index: ElectionMeta[] }) {
  const now = useNow();
  const next = UPCOMING.find((u) => new Date(u.when).getTime() > now) || UPCOMING[0];
  const days = Math.max(0, Math.ceil((new Date(next.when).getTime() - now) / 86400000));
  const t0 = new Date("2026-09-01").getTime(), t1 = new Date("2031-12-31").getTime();
  return (
    <div className="page">
      <div className="page-inner">
        <div className="hero glass">
          <div className="hero-k">Próximo ato eleitoral</div>
          <h1>{next.title}</h1>
          <div className="hero-when">{next.approx}</div>
          <div className="countdown"><b>~{days}</b> dias</div>
          <p className="muted">Datas previstas segundo a duração normal dos mandatos. A data exata só é fixada por decreto (Presidente da República ou Governo), e uma dissolução pode antecipar eleições.</p>
        </div>

        <div className="gantt glass">
          <div className="gantt-axis">
            {[2027, 2028, 2029, 2030, 2031].map((y) => (
              <span key={y} style={{ left: `${((new Date(y + "-01-01").getTime() - t0) / (t1 - t0)) * 100}%` }}>{y}</span>
            ))}
            <span className="today" style={{ left: `${((now - t0) / (t1 - t0)) * 100}%` }}>hoje</span>
          </div>
          {UPCOMING.map((u) => (
            <div className="gantt-row" key={u.type}>
              <span className="gantt-l">{u.title}</span>
              <div className="gantt-track">
                <span className="gantt-pt" style={{ left: `${((new Date(u.when).getTime() - t0) / (t1 - t0)) * 100}%`, background: TYPE_COLOR[u.type] }} />
              </div>
            </div>
          ))}
        </div>

        <div className="cards-grid">
          {UPCOMING.map((u) => {
            const last = index.find((m) => m.id === u.last);
            return (
              <div className="ucard glass" key={u.type} style={{ ["--c" as any]: TYPE_COLOR[u.type] }}>
                <div className="ucard-type">{u.title}</div>
                <div className="ucard-when">{u.approx}</div>
                <p>{u.desc}</p>
                <div className="ucard-meta">
                  <span>Mandato: {u.mandate}</span>
                  {last && <a href={`#/${last.id}`}>Última: {fmtDate(last.date)} →</a>}
                </div>
              </div>
            );
          })}
        </div>

        <div className="glass box">
          <h3>Eleições intercalares a decorrer</h3>
          <ul>{INTERCALARES.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="muted small">
            Fonte: <a href="https://www.cne.pt/content/calendario" target="_blank" rel="noreferrer">Comissão Nacional de Eleições — Calendário</a>.
            Os resultados de novas eleições são acrescentados ao atlas a partir das folhas oficiais da SGMAI (ver README: <code>npm run data</code>).
          </p>
        </div>
      </div>
    </div>
  );
}
