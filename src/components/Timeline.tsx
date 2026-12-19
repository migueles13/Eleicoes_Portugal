import { useEffect, useRef } from "react";
import type { ElectionMeta } from "../lib/data";
import { partyColor, partyLabel, family, FAMILY_NAMES } from "../lib/parties";
import type { Tab } from "../App";

type Props = { list: ElectionMeta[]; current?: ElectionMeta; onPick: (id: string) => void; tab: Tab };

const BODIES = [
  { id: "CM", label: "Câmara Municipal" },
  { id: "AM", label: "Assembleia Municipal" },
  { id: "AF", label: "Assembleia de Freguesia" },
];

function shortLead(l: string) {
  const f = family(l);
  if (f === "PSD") return /CDS|^AD$/.test(l) ? "AD" : "PSD";
  if (FAMILY_NAMES[f] && f !== "OTHER" && f !== "IND" && f.length <= 6) return f === "CDU" && /APU|FEPU/.test(l) ? l : f;
  const lab = partyLabel(l);
  return lab.split(" ").slice(-1)[0];
}

export default function Timeline({ list, current, onPick, tab }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const body = current?.body;
  let items = list;
  if (tab === "AL") items = list.filter((m) => m.body === (body || "CM"));
  if (tab === "REG") items = list.filter((m) => m.type === current?.type);
  const regGroups = tab === "REG" ? [["ALRAM", "Madeira"], ["ALRAA", "Açores"]] : null;

  useEffect(() => {
    const el = ref.current?.querySelector(".tl-item.on") as HTMLElement | null;
    el?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [current?.id]);

  const idx = items.findIndex((m) => m.id === current?.id);
  const go = (d: number) => {
    const n = items[idx + d];
    if (n) onPick(n.id);
  };

  return (
    <div className="timeline glass">
      {tab === "AL" && (
        <div className="seg small">
          {BODIES.map((b) => (
            <button
              key={b.id}
              className={(body || "CM") === b.id ? "on" : ""}
              onClick={() => {
                const same = list.find((m) => m.body === b.id && m.year === current?.year);
                if (same) onPick(same.id);
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      {regGroups && (
        <div className="seg small">
          {regGroups.map(([t, l]) => (
            <button key={t} className={current?.type === t ? "on" : ""} onClick={() => { const last = [...list].reverse().find((m) => m.type === t); if (last) onPick(last.id); }}>{l}</button>
          ))}
        </div>
      )}
      <div className="tl-row">
        <button className="tl-arrow" onClick={() => go(-1)} disabled={idx <= 0}>‹</button>
        <div className="tl-track" ref={ref}>
          {items.map((m) => {
            const lead = m.top?.[0]?.[0];
            return (
              <button key={m.id} className={"tl-item" + (m.id === current?.id ? " on" : "")} onClick={() => onPick(m.id)} title={m.name}>
                <span className="tl-dot" style={{ background: lead ? partyColor(lead) : "#555" }} />
                <span className="tl-year">{m.year}</span>
                {m.round && <span className="tl-round">{m.round}.ª</span>}
                {lead && <span className="tl-lead">{shortLead(lead)}</span>}
              </button>
            );
          })}
        </div>
        <button className="tl-arrow" onClick={() => go(1)} disabled={idx < 0 || idx >= items.length - 1}>›</button>
      </div>
    </div>
  );
}
