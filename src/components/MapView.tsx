import { useEffect, useMemo, useRef, useState } from "react";
import { geoPath, geoNaturalEarth1, geoCentroid, type GeoProjection } from "d3-geo";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { select } from "d3-selection";
import "d3-transition";
// @ts-ignore - sem tipos para a projeção composta
import { geoConicConformalPortugal } from "d3-composite-projections";
import type { Geo } from "../lib/data";

type Props = {
  features: Geo | null;
  overlay?: Geo | null; // fronteiras sobrepostas (ex.: concelhos sobre freguesias)
  fills: Map<string, string>;
  world?: boolean;
  selected?: string | null;
  focus?: string | null; // código a enquadrar
  onHover: (id: string | null, x: number, y: number) => void;
  onClick: (id: string) => void;
  /** margens ocupadas por painéis (para enquadrar o mapa) */
  insets: Insets;
  /** margens extra ao centrar um território (ex.: folha aberta no telemóvel) */
  viewInsets?: Insets;
  showZoom?: boolean;
  /** ecrã estreito: enquadra o continente e a Madeira (os Açores ficam a um arrasto) */
  compact?: boolean;
};
export type Insets = { t: number; r: number; b: number; l: number };

export default function MapView({ features, overlay, fills, world, selected, focus, onHover, onClick, insets, viewInsets, showZoom = true, compact = false }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [size, setSize] = useState({ w: 800, h: 800 });
  const [k, setK] = useState(1);

  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const projection: GeoProjection | null = useMemo(() => {
    if (!features) return null;
    const { w, h } = size;
    // deixa espaço para os painéis flutuantes
    const { l: padL, r: padR, t: padT, b: padB } = insets;
    const box: [[number, number], [number, number]] = [[padL, padT], [Math.max(padL + 200, w - padR), Math.max(padT + 200, h - padB)]];
    if (world) {
      return geoNaturalEarth1().fitExtent(box, { type: "Sphere" } as any);
    }
    const p = geoConicConformalPortugal();
    const fit = compact ? { type: "FeatureCollection", features: features.features.filter((f) => geoCentroid(f as any)[0] > -20) } : features;
    p.fitExtent(box, fit as any);
    return p;
  }, [features, size, world, compact, insets.t, insets.r, insets.b, insets.l]);

  const pathGen = useMemo(() => (projection ? geoPath(projection) : null), [projection]);

  const paths = useMemo(() => {
    if (!features || !pathGen) return [];
    return features.features.map((f, i) => ({ id: f.properties.id, key: (f.properties.id || "x") + "-" + i, d: pathGen(f as any) || "" }));
  }, [features, pathGen]);

  const overlayPaths = useMemo(() => {
    if (!overlay || !pathGen) return [];
    return overlay.features.map((f) => pathGen(f as any) || "");
  }, [overlay, pathGen]);

  const insetBorders = useMemo(() => {
    if (!projection || world) return "";
    const p: any = projection;
    return p.getCompositionBorders ? p.getCompositionBorders() : "";
  }, [projection, world]);

  // zoom
  useEffect(() => {
    const svg = select(svgRef.current!);
    const z = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, world ? 40 : 60])
      .on("zoom", (ev) => {
        gRef.current?.setAttribute("transform", ev.transform.toString());
        setK(ev.transform.k);
      });
    svg.call(z as any).on("dblclick.zoom", null);
    zoomRef.current = z;
  }, [world]);

  // reset ao mudar de geometria (mundo vs portugal)
  useEffect(() => {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).call(zoomRef.current.transform as any, zoomIdentity);
  }, [world]);

  // enquadrar o território em foco
  useEffect(() => {
    if (!svgRef.current || !zoomRef.current || !pathGen || !features) return;
    const svg = select(svgRef.current);
    if (!focus) {
      svg.transition().duration(750).call(zoomRef.current.transform as any, zoomIdentity);
      return;
    }
    const f = features.features.find((x) => x.properties.id === focus) || overlay?.features.find((x) => x.properties.id === focus);
    if (!f) return;
    const [[x0, y0], [x1, y1]] = pathGen.bounds(f as any);
    const { w, h } = size;
    const v = viewInsets || insets;
    const vw = Math.max(120, w - v.l - v.r), vh = Math.max(120, h - v.t - v.b);
    const cx = v.l + vw / 2, cy = v.t + vh / 2;
    // mesmo enquadramento de antes no desktop, mas sem sair da área visível (telemóvel)
    const s = Math.min(world ? 8 : 9, 0.45 / Math.max((x1 - x0) / w, (y1 - y0) / h), 0.7 / Math.max((x1 - x0) / vw, (y1 - y0) / vh));
    const t = zoomIdentity.translate(cx, cy).scale(Math.max(1, s)).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(900).call(zoomRef.current.transform as any, t);
  }, [focus, features, overlay, pathGen, size, world, viewInsets?.t, viewInsets?.b]);

  const sw = k > 6 ? 0.9 : 0.6;

  return (
    <div ref={wrap} className="map-wrap">
      <svg ref={svgRef} width={size.w} height={size.h} className="map-svg">
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g ref={gRef}>
          {world && pathGen && <path d={pathGen({ type: "Sphere" } as any) || ""} className="sphere" />}
          <g className="regions" onMouseLeave={() => onHover(null, 0, 0)}>
            {paths.map((p) => (
              <path
                key={p.key}
                d={p.d}
                fill={fills.get(p.id) || (world ? "#1c2433" : "#1a2130")}
                stroke="rgba(10,14,22,0.9)"
                strokeWidth={sw}
                vectorEffect="non-scaling-stroke"
                className={"region" + (fills.has(p.id) ? " has-data" : "")}
                onMouseMove={(e) => onHover(p.id, e.clientX, e.clientY)}
                onClick={() => onClick(p.id)}
              />
            ))}
          </g>
          {overlayPaths.length > 0 && (
            <g className="overlay" pointerEvents="none">
              {overlayPaths.map((d, i) => (
                <path key={i} d={d} fill="none" stroke="rgba(235,240,255,0.55)" strokeWidth={sw * 1.6} />
              ))}
            </g>
          )}
          {selected && (
            <g pointerEvents="none">
              {(paths.some((p) => p.id === selected)
                ? paths.filter((p) => p.id === selected)
                : (overlay?.features || []).filter((f) => f.properties.id === selected).map((f) => ({ id: f.properties.id, d: pathGen?.(f as any) || "" }))
              ).map((p) => (
                <path key={p.id} d={p.d} fill="none" stroke="#fff" strokeWidth={2.2} vectorEffect="non-scaling-stroke" filter="url(#glow)" />
              ))}
            </g>
          )}
          {insetBorders && <path d={insetBorders} className="inset-border" strokeWidth={sw * 1.5} />}
        </g>
      </svg>
      {showZoom && <div className="zoom-ctl glass">
        <button onClick={() => zoomRef.current && select(svgRef.current!).transition().call(zoomRef.current.scaleBy as any, 1.6)}>+</button>
        <button onClick={() => zoomRef.current && select(svgRef.current!).transition().call(zoomRef.current.scaleBy as any, 1 / 1.6)}>−</button>
        <button title="Repor" onClick={() => zoomRef.current && select(svgRef.current!).transition().duration(700).call(zoomRef.current.transform as any, zoomIdentity)}>⤢</button>
      </div>}
    </div>
  );
}
