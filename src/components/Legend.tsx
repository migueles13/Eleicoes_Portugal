import { useMemo } from "react";
import { winner, type Election, type Rec } from "../lib/data";
import { groupLabel, partyColor, partyGroup, partyLabel } from "../lib/parties";
import type { Mode } from "../App";

type Props = { el: Election; recs: Record<string, Rec>; mode: Mode; focusParty: string; onParty: (p: string) => void };

export default function Legend({ el, recs, mode, focusParty, onParty }: Props) {
  const wins = useMemo(() => {
    // agrupa listas da mesma coligação (ex.: AD e AD+PPM)
    const m = new Map<string, { n: number; rep: string }>();
    for (const r of Object.values(recs)) {
      const w = winner(r);
      if (!w) continue;
      const lab = el.parties[w.p], g = partyGroup(lab);
      const cur = m.get(g);
      if (cur) cur.n++; else m.set(g, { n: 1, rep: lab });
    }
    return [...m.entries()].map(([g, v]) => [g, v.n, v.rep] as [string, number, string]).sort((a, b) => b[1] - a[1]);
  }, [recs, el]);
  const total = wins.reduce((s, x) => s + x[1], 0);

  if (mode === "winner") {
    return (
      <div className="legend glass">
        <div className="legend-h">Territórios ganhos <span className="muted">({total})</span></div>
        <div className="legend-items">
          {wins.slice(0, 9).map(([p, n, rep]) => (
            <button key={p} className="legend-item" onClick={() => onParty(rep)} title="Ver força deste partido">
              <i style={{ background: partyColor(p) }} />
              <span>{groupLabel(p)}</span>
              <b>{n}</b>
            </button>
          ))}
          {wins.length > 9 && <span className="muted small">+{wins.length - 9} outras</span>}
        </div>
        <div className="legend-note muted small">Intensidade da cor = percentagem do vencedor</div>
      </div>
    );
  }
  const col = mode === "party" ? partyColor(focusParty) : "#5EEAD4";
  return (
    <div className="legend glass">
      <div className="legend-h">{mode === "party" ? `Votação em ${partyLabel(focusParty)}` : "Participação eleitoral"}</div>
      <div className="grad" style={{ background: `linear-gradient(90deg, rgb(24,30,42), ${col})` }} />
      <div className="grad-l muted small"><span>{mode === "party" ? "0%" : "mais baixa"}</span><span>{mode === "party" ? "máximo" : "mais alta"}</span></div>
    </div>
  );
}
