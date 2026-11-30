#!/usr/bin/env bash
# Rebuild public/data/{a0,a1}.topo.json (and cities.json) from Natural Earth.
# Detail matches Alamasim: Visvalingam 36% of the 10m admin-1 points, 60000-step quantization.
# Countries are NOT a separate file: they are the provinces merged by country, so country edges and
# coastlines sit exactly on province edges. Then check-geo.mjs refuses any change to the keys.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p raw
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
# The two map sources are also in ../Alamasim/data-raw (admin1_10m.geojson, countries.geojson).
for f in ne_10m_admin_1_states_provinces ne_50m_admin_0_countries ne_10m_populated_places_simple; do
  [ -f raw/$f.geojson ] || curl -L -o raw/$f.geojson $NE/$f.geojson
done
# Keep the current files to compare keys against.
cp ../public/data/a0.topo.json raw/prev_a0.topo.json
cp ../public/data/a1.topo.json raw/prev_a1.topo.json
python3 slim_geo.py
Q=60000
npx -y mapshaper raw/a1_slim.geojson -simplify visvalingam 36% keep-shapes \
  -o raw/a1_simpl.json format=topojson quantization=$Q
npx -y mapshaper raw/a1_simpl.json -filter-fields n,c,k -rename-layers a1_slim \
  -o ../public/data/a1.topo.json format=topojson quantization=$Q
npx -y mapshaper raw/a1_simpl.json -filter 'h !== ""' -dissolve h -rename-fields c=h \
  -join raw/a0_slim.geojson keys=c,c fields=n,ct,s -filter-fields n,c,ct,s -rename-layers a0_slim \
  -o ../public/data/a0.topo.json format=topojson quantization=$Q
node fill-null-geo.mjs
node check-geo.mjs
