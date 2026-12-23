# SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
# Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
"""Load OrbitHop's exported element sets with the reference Python sgp4 library (pip install sgp4)."""
import math, sys
from sgp4.api import Satrec
lines = [l for l in open(sys.argv[1]).read().splitlines() if l.strip()]
count = 0
for i in range(0, len(lines), 3):
    sat = Satrec.twoline2rv(lines[i + 1], lines[i + 2])
    err, r, _ = sat.sgp4(sat.jdsatepoch, sat.jdsatepochF + 1 / 24)
    assert err == 0, lines[i]
    assert abs(math.sqrt(sum(x * x for x in r)) - 6921) < 15, lines[i]
    count += 1
print(f'{count} element sets propagate with sgp4 at 550 km')
