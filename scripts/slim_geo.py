"""Slim Natural Earth GeoJSON down to the properties Wayfarer uses.
Inputs (download into scripts/raw/ first, see build-geo.sh):
  ne_10m_admin_1_states_provinces.geojson, ne_50m_admin_0_countries.geojson,
  ne_10m_populated_places_simple.geojson
Outputs: a1_slim.geojson, a0_slim.geojson, ../public/data/cities.json
"""
import json, os
os.chdir(os.path.join(os.path.dirname(__file__), 'raw'))
# Admin-1 units whose country code has no country in the 50m countries file. Countries are built by
# merging provinces, so these merge into the country they sit in (as the 50m file draws them);
# Spratly (PGA) has none and stays province-only. Their province keys are unchanged.
HOST = {'KAB': 'KAZ', 'ESB': 'CYP', 'WSB': 'CYP', 'USG': 'CUB', 'GIB': 'ESP', 'UMI': 'USA', 'CLP': 'FRA', 'CSI': 'AUS', 'PGA': ''}
a1 = json.load(open('ne_10m_admin_1_states_provinces.geojson'))
for f in a1['features']:
    p = f['properties']; i = p.get('iso_3166_2') or ''
    # REGION KEY SCHEME: saved data depends on this. Do not change without a migration.
    k = i if (i and not i.startswith('-') and len(i) > 3) else (p['adm0_a3'] + ':' + (p['name'] or ''))
    # 'h' is only used to merge provinces into countries (build-geo.sh) and is dropped from the output.
    f['properties'] = {'n': p['name'], 'c': p['adm0_a3'], 'k': k, 'h': HOST.get(p['adm0_a3'], p['adm0_a3'])}
json.dump(a1, open('a1_slim.geojson', 'w'))
a0 = json.load(open('ne_50m_admin_0_countries.geojson'))
for f in a0['features']:
    p = f['properties']
    f['properties'] = {'n': p['NAME'], 'c': p['ADM0_A3'], 'ct': p.get('CONTINENT'),
                       's': 1 if p.get('TYPE') in ('Sovereign country', 'Country') else 0}
json.dump(a0, open('a0_slim.geojson', 'w'))
if not os.path.exists('ne_10m_populated_places_simple.geojson'):
    print('no populated places file: cities.json left as is'); raise SystemExit
cs = json.load(open('ne_10m_populated_places_simple.geojson'))
out = []
for f in cs['features']:
    p = f['properties']
    if p['pop_max'] >= 100000 or p['adm0cap'] == 1 or p['featurecla'] in ('Admin-0 capital', 'Admin-0 capital alt'):
        out.append([p['name'], p['adm0_a3'], p['adm1name'] or '', round(p['longitude'], 3), round(p['latitude'], 3), p['pop_max']])
out.sort(key=lambda r: -r[5])
json.dump(out, open('../../public/data/cities.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'cities')
