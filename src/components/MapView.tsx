import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geoPath, geoNaturalEarth1, geoCentroid, type GeoPermissibleObjects } from "d3-geo";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { select } from "d3-selection";
import "d3-transition";
// @ts-ignore - sem tipos para a projeção composta
import { geoConicConformalPortugal } from "d3-composite-projections";
import type { Geo } from "../lib/data";
import { regionProjection, mainPart } from "../lib/regionProjection";

type Props = {
  features: Geo | null;
  /** geometria leve usada para enquadrar o mapa (todos os níveis ficam com a mesma projeção) */
  fitTo?: Geo | null;
  /** regionais: mostra só a Madeira ("3") ou os Açores ("4"), com projeção própria */
  region?: "3" | "4";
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

export default function MapView({ features, fitTo, region, overlay, fills, world, selected, focus, onHover, onClick, insets, viewInsets, showZoom = true, compact = false }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [size, setSize] = useState({ w: 800, h: 800 });
  // só interessa saber se o zoom passou o limiar (traço mais grosso): evita redesenhar a cada fotograma
  const [big, setBig] = useState(false);
  const bigRef = useRef(false);
  // callbacks estáveis para a camada das regiões (que é memorizada)
  const hoverRef = useRef(onHover);
  const clickRef = useRef(onClick);
  hoverRef.current = onHover;
  clickRef.current = onClick;
  const handleHover = useCallback((id: string | null, x: number, y: number) => hoverRef.current(id, x, y), []);
  const handleClick = useCallback((id: string) => clickRef.current(id), []);

  useEffect(() => {
    const el = wrap.current!;
    // com o mapa escondido (ex.: página dos deputados) o tamanho é 0×0: mantém o último tamanho válido,
    // senão o zoom do d3 divide por zero e as transições dão translate(NaN,NaN)
    const measure = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) setSize({ w: el.clientWidth, h: el.clientHeight });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  // projeção (nacional composta, mundo ou de uma região) e as caixas de ilhas deslocadas que ela tiver
  const view = useMemo(() => {
    if (!features) return null;
    const { w, h } = size;
    // deixa espaço para os painéis flutuantes
    const { l: padL, r: padR, t: padT, b: padB } = insets;
    const box: [[number, number], [number, number]] = [[padL, padT], [Math.max(padL + 200, w - padR), Math.max(padT + 200, h - padB)]];
    if (world) return { projection: geoNaturalEarth1().fitExtent(box, { type: "Sphere" } as any), boxes: [] };
    if (region) return regionProjection(region, box);
    // enquadra sempre pelo mesmo contorno leve (distritos): igual em todos os níveis e muito mais rápido
    const base = fitTo || features;
    const p = geoConicConformalPortugal();
    const fit = compact ? { type: "FeatureCollection", features: base.features.filter((f) => geoCentroid(f as any)[0] > -20) } : base;
    p.fitExtent(box, fit as any);
    return { projection: p, boxes: [] };
  }, [world ? features : fitTo || features, !features, size, world, region, compact, insets.t, insets.r, insets.b, insets.l]);

  const projection = view?.projection || null;

  // 1 casa decimal chega (píxeis): caminhos ~3x mais curtos para o browser
  const pathGen = useMemo(() => (projection ? geoPath(projection).digits(1) : null), [projection]);

  const paths = useMemo(() => {
    if (!features || !pathGen) return [];
    let byGeo = PATH_CACHE.get(pathGen);
    if (!byGeo) PATH_CACHE.set(pathGen, (byGeo = new WeakMap()));
    let out = byGeo.get(features);
    if (!out) {
      out = features.features.map((f, i) => ({ id: f.properties.id, key: (f.properties.id || "x") + "-" + i, d: pathGen(f as any) || "" }));
      byGeo.set(features, out);
    }
    return out;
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
        const { k, x, y } = ev.transform;
        if (!isFinite(k) || !isFinite(x) || !isFinite(y)) return;
        gRef.current?.setAttribute("transform", ev.transform.toString());
        gRef.current?.style.setProperty("--k", String(k)); // letras do mapa com tamanho constante
        const b = ev.transform.k > 6;
        if (b !== bigRef.current) {
          bigRef.current = b;
          setBig(b);
        }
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
    const [[x0, y0], [x1, y1]] = pathGen.bounds((region ? mainPart(f) : f) as GeoPermissibleObjects);
    if (![x0, y0, x1, y1].every(isFinite)) return;
    const { w, h } = size;
    const v = viewInsets || insets;
    const vw = Math.max(120, w - v.l - v.r), vh = Math.max(120, h - v.t - v.b);
    const cx = v.l + vw / 2, cy = v.t + vh / 2;
    // mesmo enquadramento de antes no desktop, mas sem sair da área visível (telemóvel)
    const s = Math.min(world ? 8 : region ? 20 : 9, 0.45 / Math.max((x1 - x0) / w, (y1 - y0) / h), 0.7 / Math.max((x1 - x0) / vw, (y1 - y0) / vh));
    const t = zoomIdentity.translate(cx, cy).scale(Math.max(1, s)).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(900).call(zoomRef.current.transform as any, t);
  }, [focus, features, overlay, pathGen, size, world, viewInsets?.t, viewInsets?.b]);

  const sw = big ? 0.9 : 0.6;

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
          <Regions paths={paths} fills={fills} sw={sw} empty={world ? "#1c2433" : "#1a2130"} onHover={handleHover} onClick={handleClick} />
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
          {view?.boxes.map((b) => (
            <g key={b.label} pointerEvents="none">
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={4} className="inset-border" strokeWidth={sw * 1.5} />
              <text x={b.x} y={b.y} dy="-0.5em" className="inset-label">{b.label}</text>
            </g>
          ))}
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


type PathItem = { id: string; key: string; d: string };
// caminhos já calculados por projeção e geometria (voltar às freguesias é instantâneo)
const PATH_CACHE = new WeakMap<object, WeakMap<object, PathItem[]>>();

/** Camada dos territórios. Memorizada: o rato e o zoom não a voltam a desenhar (3000+ freguesias).
 *  Os eventos são tratados numa só escuta no grupo (delegação), pelo atributo data-id. */
const Regions = memo(function Regions({ paths, fills, sw, empty, onHover, onClick }: {
  paths: PathItem[]; fills: Map<string, string>; sw: number; empty: string;
  onHover: (id: string | null, x: number, y: number) => void; onClick: (id: string) => void;
}) {
  const idOf = (e: { target: EventTarget }) => (e.target as Element).getAttribute?.("data-id");
  return (
    <g
      className="regions"
      strokeWidth={sw}
      onMouseMove={(e) => { const id = idOf(e); if (id) onHover(id, e.clientX, e.clientY); }}
      onMouseLeave={() => onHover(null, 0, 0)}
      onClick={(e) => { const id = idOf(e); if (id) onClick(id); }}
    >
      {paths.map((p) => (
        <path
          key={p.key}
          data-id={p.id}
          d={p.d}
          fill={fills.get(p.id) || empty}
          className={fills.has(p.id) ? "region has-data" : "region"}
        />
      ))}
    </g>
  );
});
