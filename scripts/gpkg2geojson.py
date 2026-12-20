"""Convert CAOP GeoPackage layers to WGS84 GeoJSON (no GDAL needed)."""
import sqlite3, struct, json, sys, glob, os
from shapely import wkb
from shapely.ops import transform
from shapely.geometry import mapping
import pyproj

def parse_gpkg_blob(b):
    flags = b[3]
    env = (flags >> 1) & 7
    envsize = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]
    return wkb.loads(bytes(b[8 + envsize:]))

def export(gpkgs, suffix, out, fields):
    feats = []
    for g in gpkgs:
        c = sqlite3.connect(g)
        for t, srs in c.execute("select table_name, srs_id from gpkg_contents where data_type='features'"):
            if not t.endswith(suffix):
                continue
            tr = pyproj.Transformer.from_crs(srs, 4326, always_xy=True).transform
            cols = [r[1] for r in c.execute(f'pragma table_info("{t}")')]
            for row in c.execute(f'select * from "{t}"'):
                rec = dict(zip(cols, row))
                geom = transform(tr, parse_gpkg_blob(rec['geom']))
                props = {k: rec.get(k) for k in fields if k in rec}
                feats.append({"type": "Feature", "properties": props, "geometry": mapping(geom)})
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False)
    print(out, len(feats))

if __name__ == "__main__":
    base = sys.argv[1]; outdir = sys.argv[2]
    gp = glob.glob(os.path.join(base, "*", "*CAOP2024.gpkg"))
    export(gp, "_municipios", os.path.join(outdir, "municipios2024.geojson"), ["dtmn", "municipio", "distrito_ilha", "nuts3", "nuts2", "nuts1"])
    export(gp, "_freguesias", os.path.join(outdir, "freguesias2024.geojson"), ["dtmnfr", "freguesia", "municipio", "designacao_simplificada"])
    # CAOP 2025 (continente; as ilhas não mudaram): https://geo2.dgterritorio.gov.pt/caop/CAOP_Continente_2025-gpkg.zip
    gp25 = glob.glob(os.path.join(base, "*", "*CAOP2025.gpkg"))
    if gp25:
        export(gp25, "_freguesias", os.path.join(outdir, "freguesias2025_cont.geojson"), ["dtmnfr", "freguesia", "municipio"])
