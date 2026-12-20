#!/usr/bin/env bash
# Gera TopoJSON simplificados em public/data/geo a partir dos ficheiros CAOP em data-raw.
set -e
cd "$(dirname "$0")/.."
G=data-raw/geo; X=data-raw/caop/x; O=public/data/geo; T=data-raw/geo/tmp
mkdir -p $O $T
MS="npx -y mapshaper"

# Concelhos 2024 (308) + campos de agregação
$MS $G/municipios2024.geojson \
  -each 'id=dtmn+"00"; name=municipio; d=(dtmn[0]=="3")?"300000":(dtmn[0]=="4")?"400000":dtmn.slice(0,2)+"0000"; n3=nuts3; n2=nuts2; delete dtmn; delete municipio; delete distrito_ilha; delete nuts3; delete nuts2; delete nuts1' \
  -simplify 4% weighted keep-shapes \
  -o $T/concelhos.json format=geojson precision=0.0001

# Base: concelhos, distritos (círculos eleitorais), NUTS III e NUTS II
$MS $T/concelhos.json name=concelhos \
  -dissolve d name=distritos +  \
  -target concelhos -dissolve n3 copy-fields=n2 name=nuts3 + \
  -target concelhos -dissolve n2 name=nuts2 + \
  -target concelhos,distritos,nuts3,nuts2 \
  -o $O/base.topo.json format=topojson quantization=100000 target=*

# Freguesias 2024 (3092) — eleições de 2013 a maio de 2025
$MS $G/freguesias2024.geojson -each 'id=dtmnfr; name=designacao_simplificada||freguesia; delete dtmnfr; delete freguesia; delete municipio; delete designacao_simplificada' \
  -simplify 5% weighted keep-shapes -rename-layers freguesias -o $O/freg2024.topo.json format=topojson quantization=100000

# Freguesias 2012 (antes da reorganização de 2013)
for f in Cont ArqMadeira ArqAcores_GCentral ArqAcores_GOcidental ArqAcores_GOriental; do
  $MS $X/${f}_AAd_CAOP20121/${f}_AAd_CAOP20121.shp encoding=latin1 \
    -each 'id=(typeof Dicofre!="undefined")?Dicofre:DICOFRE; name=(typeof Freguesia!="undefined")?Freguesia:(typeof FREGUESIA!="undefined")?FREGUESIA:""' -filter-fields id,name \
    -dissolve id copy-fields=name -proj wgs84 -o $T/f2012_$f.json format=geojson
done
$MS -i $T/f2012_*.json combine-files -merge-layers force \
  -simplify 5% weighted keep-shapes -rename-layers freguesias -o $O/freg2012.topo.json format=topojson quantization=100000
# Freguesias 2025 (3259, desagregação de 2025): continente da CAOP 2025 (GeoPackage da DGT, via gpkg2geojson.py) + ilhas (sem alterações) da CAOP 2024
if [ -s $G/freguesias2025_cont.geojson ] && [ $(stat -c %s $G/freguesias2025_cont.geojson) -gt 20000000 ]; then
  $MS $G/freguesias2024.geojson -filter 'dtmnfr[0]=="3"||dtmnfr[0]=="4"' -o $T/f2025_ilhas.json format=geojson
  $MS -i $G/freguesias2025_cont.geojson $T/f2025_ilhas.json combine-files -merge-layers force \
    -each 'id=dtmnfr; name=(typeof designacao_simplificada!="undefined" && designacao_simplificada)||freguesia' -filter-fields id,name \
    -simplify 5% weighted keep-shapes -rename-layers freguesias -o $O/freg2025.topo.json format=topojson quantization=100000
fi
echo OK
