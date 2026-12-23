# SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
# Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
"""Regenerate itu-reference.json with ITU-Rpy (pip install itur). Not needed to run OrbitHop."""
import json, warnings
import itur
warnings.filterwarnings('ignore')
SITES = {'Pune': [18.52, 73.86], 'Jaipur': [26.91, 75.79], 'Kochi': [9.93, 76.27], 'Guwahati': [26.14, 91.74]}
HS = {'Pune': 0.5778, 'Jaipur': 0.4416, 'Kochi': 0.003, 'Guwahati': 0.0795}
rows = []
for site, (lat, lon) in SITES.items():
    for f in (12, 20, 30):
        for el in (25, 35, 45, 60, 75, 89):
            for rate in (1, 10, 40, 100, 160):
                a = itur.rain_attenuation(lat, lon, f, el, hs=HS[site], p=0.01, R001=rate, tau=45)
                rows.append([site, f, el, rate, round(float(a.value), 9)])
json.dump({'generator': 'ITU-Rpy ' + itur.__version__, 'rows': rows}, open('itu-reference.json', 'w'))
