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
R001 = {'Pune': 63.36, 'Jaipur': 61.79, 'Kochi': 106.62, 'Guwahati': 89.29}
# Step 10 of P.618, the fade exceeded for p percent of the year. 25 degrees is left out on purpose: the
# recommendation puts it in the high-elevation branch and ITU-Rpy 0.4.0 in the low one, a 0.4% difference.
yearly = [[site, f, el, p, round(float(itur.rain_attenuation(lat, lon, f, el, hs=HS[site], p=p, R001=R001[site], tau=45).value), 9)]
          for site, (lat, lon) in SITES.items() for f in (12, 20) for el in (15, 26, 40, 60, 85)
          for p in (0.001, 0.003, 0.01, 0.05, 0.3, 0.99, 1.5, 5)]
json.dump({'generator': 'ITU-Rpy ' + itur.__version__, 'rows': rows, 'yearly': yearly}, open('itu-reference.json', 'w'))
