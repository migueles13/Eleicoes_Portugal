import { geoMercator, type GeoStream, type GeoStreamWrapper } from "d3-geo";
import type { Feature, Geometry } from "geojson";
import type { GeoProps } from "./data";

/** Mapa de uma só região autónoma. As ilhas muito afastadas são aproximadas do grupo principal (todas à mesma
 *  escala) e ficam dentro de uma caixa tracejada, como as regiões no mapa nacional. */
type Shift = { label: string; test: (lon: number, lat: number) => boolean; by: [number, number]; box: [number, number, number, number] };
type Region = { extent: [number, number, number, number]; shifts: Shift[] };
// caixas e enquadramento em [oeste, sul, este, norte], já depois da deslocação
const REGION: Record<"3" | "4", Region> = {
  "3": {
    extent: [-17.31, 32.36, -16.24, 33.16],
    shifts: [{ label: "Selvagens", test: (_lon, lat) => lat < 31, by: [-1.22, 2.95], box: [-17.28, 32.94, -17.05, 33.13] }],
  },
  "4": {
    extent: [-29.46, 37.77, -25.88, 39.16],
    shifts: [
      { label: "Grupo Ocidental", test: (lon) => lon < -30, by: [1.95, -0.65], box: [-29.42, 38.66, -29.05, 39.14] },
      { label: "Grupo Oriental", test: (lon) => lon > -26, by: [-0.95, 0.9], box: [-26.87, 37.78, -25.89, 38.87] },
    ],
  },
};

export type Box = { label: string; x: number; y: number; w: number; h: number };

export function regionProjection(region: "3" | "4", fit: [[number, number], [number, number]]): { projection: GeoStreamWrapper; boxes: Box[] } {
  const { extent: [w, s, e, n], shifts } = REGION[region];
  const merc = geoMercator().fitExtent(fit, { type: "MultiPoint", coordinates: [[w, s], [e, n]] });
  const projection: GeoStreamWrapper = {
    stream(out: GeoStream): GeoStream {
      const m = merc.stream(out);
      return {
        point(x, y) {
          const sh = shifts.find((k) => k.test(x, y));
          m.point(sh ? x + sh.by[0] : x, sh ? y + sh.by[1] : y);
        },
        lineStart() { m.lineStart(); },
        lineEnd() { m.lineEnd(); },
        polygonStart() { m.polygonStart(); },
        polygonEnd() { m.polygonEnd(); },
      };
    },
  };
  const boxes = shifts.map(({ label, box }) => {
    const [x0, y0] = merc([box[0], box[3]])!, [x1, y1] = merc([box[2], box[1]])!;
    return { label, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
  return { projection, boxes };
}

/** território sem as Selvagens (pertencem ao Funchal), para o enquadramento ir à cidade e não ao mar */
export function mainPart(f: Feature<Geometry, GeoProps>): Feature<Geometry, GeoProps> {
  if (f.geometry.type !== "MultiPolygon") return f;
  const main = f.geometry.coordinates.filter((p) => p[0][0][1] > 31);
  return main.length ? { ...f, geometry: { ...f.geometry, coordinates: main } } : f;
}
