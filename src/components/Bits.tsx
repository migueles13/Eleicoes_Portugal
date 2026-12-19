import { partyColor, partyLabel } from "../lib/parties";
import { fmtInt, fmtPct, validVotes, photoKey, photoUrl, type Photo, type Rec } from "../lib/data";

/** Foto redonda com anel na cor do partido; iniciais quando não há foto */
export function Avatar({ label, photo, size = 34 }: { label: string; photo?: Photo; size?: number }) {
  const col = partyColor(label);
  const initials = photoKey(label).split(" ").filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join("");
  return (
    <span className="avatar" style={{ width: size, height: size, boxShadow: `0 0 0 2px ${col}` }} title={photo ? `Foto: ${photo.author || "Wikimedia Commons"} · ${photo.license}` : undefined}>
      {photo ? <img src={photoUrl(photo)} alt="" loading="lazy" /> : <span style={{ fontSize: size * 0.36 }}>{initials}</span>}
    </span>
  );
}

export function PartyDot({ label, size = 10 }: { label: string; size?: number }) {
  return <span className="dot" style={{ background: partyColor(label), width: size, height: size }} />;
}

export function Bars({ rec, parties, max = 8, onParty, photos }: { rec: Rec; parties: string[]; max?: number; onParty?: (p: string) => void; photos?: Record<string, Photo> }) {
  const tot = validVotes(rec) + (rec.b || 0) + (rec.u || 0) || 1;
  const seats = new Map(rec.m || []);
  const pres = new Map(rec.p || []);
  const rows = rec.r.slice(0, max);
  const rest = rec.r.slice(max).reduce((s, x) => s + x[1], 0);
  const top = rows.length ? rows[0][1] / tot : 1;
  return (
    <div className="bars">
      {rows.map(([p, v], i) => {
        const lab = parties[p];
        const share = v / tot;
        return (
          <div className={"bar-row" + (i === 0 ? " lead" : "") + (photos ? " with-avatar" : "")} key={p} onClick={() => onParty?.(lab)} title={lab}>
            {photos && <Avatar label={lab} photo={photos[photoKey(lab)]} />}
            <div className="bar-main">
            <div className="bar-head">
              <span className="bar-name"><PartyDot label={lab} />{partyLabel(lab)}</span>
              <span className="bar-val">
                {seats.get(p) ? <span className="seat-chip">{seats.get(p)} {seats.get(p) === 1 ? "mand." : "mand."}</span> : null}
                {pres.get(p) ? <span className="seat-chip pres">{pres.get(p)} pres.</span> : null}
                <b>{fmtPct(share)}</b>
              </span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${(share / top) * 100}%`, background: partyColor(lab) }} />
            </div>
            <div className="bar-sub">{fmtInt(v)} votos</div>
            </div>
          </div>
        );
      })}
      {rest > 0 && <div className="bar-rest">Outros: {fmtInt(rest)} votos ({fmtPct(rest / tot)})</div>}
    </div>
  );
}

/** Hemiciclo simples (pontos em semicírculo) */
export function Hemicycle({ seats, parties, color = partyColor }: { seats: [number, number][]; parties: string[]; color?: (l: string) => string }) {
  const total = seats.reduce((s, x) => s + x[1], 0);
  if (!total) return null;
  // ordem esquerda -> direita aproximada
  const order = ["UDP", "MRPP", "BE", "CDU", "LIVRE", "PS", "PAN", "JPP", "PRD", "OTHER", "IND", "PSD", "CDS", "PPM", "IL", "CH", "ADN"];
  const famOf = (l: string) => {
    // ordenar via família
    const lab = l.startsWith("__") ? l.slice(2) : l.toUpperCase();
    if (/BE|B\.E/.test(lab)) return "BE";
    if (/PCP|CDU|APU|FEPU/.test(lab)) return "CDU";
    if (/PSD|PPD|^AD$/.test(lab)) return "PSD";
    if (/^PS|FRS/.test(lab)) return "PS";
    if (/CDS/.test(lab)) return "CDS";
    if (/^CH/.test(lab)) return "CH";
    if (/^IL/.test(lab)) return "IL";
    if (/^L$|LIVRE/.test(lab)) return "LIVRE";
    if (/PAN/.test(lab)) return "PAN";
    if (/UDP/.test(lab)) return "UDP";
    if (/PRD/.test(lab)) return "PRD";
    if (/JPP/.test(lab)) return "JPP";
    return "OTHER";
  };
  const sorted = [...seats].filter((s) => s[1] > 0).sort((a, b) => order.indexOf(famOf(parties[a[0]])) - order.indexOf(famOf(parties[b[0]])));
  const colors: string[] = [];
  for (const [p, n] of sorted) for (let i = 0; i < n; i++) colors.push(color(parties[p]));
  // gerar posições
  const rows = Math.max(3, Math.round(Math.sqrt(total / 3.2)));
  const R = 100, r0 = 38;
  const pts: { x: number; y: number; a: number }[] = [];
  const radii = Array.from({ length: rows }, (_, i) => r0 + ((R - r0) * (i + 0.5)) / rows);
  const lens = radii.map((r) => r);
  const sumL = lens.reduce((a, b) => a + b, 0);
  let counts = radii.map((r) => Math.floor((total * r) / sumL));
  let diff = total - counts.reduce((a, b) => a + b, 0);
  for (let i = rows - 1; diff > 0; i = (i - 1 + rows) % rows, diff--) counts[i]++;
  radii.forEach((r, i) => {
    const n = counts[i];
    for (let j = 0; j < n; j++) {
      const a = Math.PI - (Math.PI * (j + 0.5)) / n;
      pts.push({ x: 110 + r * Math.cos(a), y: 108 - r * Math.sin(a), a });
    }
  });
  pts.sort((p, q) => q.a - p.a);
  const dotR = Math.min(4.2, (R - r0) / rows / 2.3);
  const maj = Math.floor(total / 2) + 1;
  return (
    <div className="hemi">
      <svg viewBox="0 0 220 115">
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={dotR} fill={colors[i] || "#444"} />
        ))}
        <text x="110" y="100" textAnchor="middle" className="hemi-total">{total}</text>
        <text x="110" y="112" textAnchor="middle" className="hemi-sub">maioria: {maj}</text>
      </svg>
    </div>
  );
}
