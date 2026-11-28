#!/usr/bin/env bash
# Rebuild public/data/*.json from Natural Earth. Only needed to change map detail or city coverage.
# Raise the simplify % for more detailed borders (bigger files).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_1_states_provinces ne_50m_admin_0_countries ne_10m_populated_places_simple; do
  [ -f raw/$f.geojson ] || curl -L -o raw/$f.geojson $NE/$f.geojson
done
python3 slim_geo.py
npx -y mapshaper raw/a1_slim.geojson -simplify visvalingam 3% keep-shapes -o ../public/data/a1.topo.json format=topojson quantization=20000
npx -y mapshaper raw/a0_slim.geojson -simplify visvalingam 20% keep-shapes -o ../public/data/a0.topo.json format=topojson quantization=20000
