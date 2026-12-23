#!/bin/bash
# Gets the raw map data for make-map.py from OpenStreetMap (© OpenStreetMap contributors, ODbL),
# through a public Overpass server. Only needed when the map itself should be redrawn (a new
# road, a changed park), not for new places: those come from the app's listings on every build.
#
#   scripts/map/fetch-osm.sh /tmp/osm && python3 scripts/map/make-map.py /tmp/osm
set -e
OUT=${1:?a folder for the raw data}
SERVER=${OVERPASS:-https://overpass-api.de/api/interpreter}
mkdir -p "$OUT"
R="-26.90,152.55,-25.85,153.25"   # everywhere the listings go, bar K'gari
C="-26.56,152.96,-26.32,153.13"   # Noosa, Tewantin to Peregian: streets and town parks
H="-26.45,153.06,-26.36,153.13"   # the national park headland: walking tracks
get() {
  for try in 1 2 3 4; do
    curl -sS -m 120 -A 'noosa-site-map/1.0' -o "$OUT/$1.json" --data-urlencode "data=[out:json][timeout:90];$2out geom;" "$SERVER" || true
    if head -c1 "$OUT/$1.json" 2>/dev/null | grep -q '{'; then echo "$1 done"; return; fi
    sleep 8
  done
  echo "$1: no answer from $SERVER"; exit 1
}
get coast   "way[\"natural\"=\"coastline\"]($R);"
get water   "(way[\"natural\"=\"water\"]($R);relation[\"natural\"=\"water\"]($R);way[\"waterway\"=\"riverbank\"]($R););"
get beach   "(way[\"natural\"=\"beach\"]($R);relation[\"natural\"=\"beach\"]($R););"
get parks   "(way[\"boundary\"~\"national_park|protected_area\"]($R);relation[\"boundary\"~\"national_park|protected_area\"]($R);way[\"leisure\"=\"nature_reserve\"]($R);relation[\"leisure\"=\"nature_reserve\"]($R););"
get green   "(way[\"leisure\"~\"^(park|golf_course)$\"]($C);relation[\"leisure\"~\"^(park|golf_course)$\"]($C););"
get roads   "way[\"highway\"~\"^(motorway|trunk|primary|secondary|tertiary)(_link)?$\"]($R);"
get streets "way[\"highway\"~\"^(residential|unclassified|living_street|pedestrian)$\"]($C);"
get tracks  "way[\"highway\"~\"^(path|footway|track)$\"]($H);"
get rides   "(way(922769836);node[\"amenity\"=\"ferry_terminal\"](-26.40,153.03,-26.38,153.09);way[\"highway\"][\"name\"~\"^(Noosa Drive|Weyba Road|Noosa Parade|Hastings Street)$\"](-26.41,153.065,-26.38,153.10);way[\"highway\"][\"junction\"=\"roundabout\"](-26.41,153.065,-26.38,153.10););"
get names   "node[\"place\"~\"^(city|town|village|suburb|hamlet|locality)$\"]($R);"
