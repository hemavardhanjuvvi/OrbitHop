# OrbitHop · Indian LEO broadband lab

[![Tests](https://github.com/hemavardhanjuvvi/OrbitHop/actions/workflows/test.yml/badge.svg)](https://github.com/hemavardhanjuvvi/OrbitHop/actions/workflows/test.yml) ![Licence: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/licence-PolyForm%20Noncommercial%201.0.0-blue)

![A globe with every satellite of Starlink's first shell and a laser path from Guwahati to Mumbai](docs/globe.png)

**Try it live: [hemavardhanjuvvi.github.io/OrbitHop](https://hemavardhanjuvvi.github.io/OrbitHop/).**

Explore how a fixed satellite terminal in India keeps its link as spacecraft move, gateways fail, monsoon rain fades the signal or service eligibility changes. OrbitHop runs offline in a browser from a downloaded copy. It cannot provide internet access, operate a radio or establish regulatory compliance.

[Indian controls and deployment gaps](INDIA.md) · [24 benchmark runs](results.csv) · [36 constellation runs](constellations.csv) · [12 monsoon runs](monsoon.csv) · [Licensing](COMMERCIAL.md)

## What it models

| Layer | OrbitHop | Checked against |
|---|---|---|
| Orbits | Synthetic, Starlink shell 1 and Kuiper 630 km Walker shells, or any CelesTrak TLE file propagated with SGP4 | Exported element sets reproduce the analytic shell within 0.5° under SGP4. Python [sgp4](https://pypi.org/project/sgp4/) loads every exported element set |
| Routing | Bent pipe, or +Grid laser links with multi-source Dijkstra to Indian gateways | Brute-force shortest paths |
| Assignment | Continuous with a latency tolerance, or Starlink's 15-second global cadence | Switch timing on every sample |
| Sky | Elevation mask and obstruction wedges, with a sky plot like a dish obstruction map | Every served satellite lies outside blocked sky |
| Weather | ITU-R P.838-3, P.839-4 and P.618-13 rain fade on the terminal slant path at 12 GHz | 680 cases from [ITU-Rpy](https://github.com/inigodelportillo/ITU-Rpy), worst relative error 4 × 10⁻⁶ |
| Average year | Hours lost to rain per year from the P.618-13 long-term statistics, averaged over the satellites in view | Same reference set, and the inverse recovers the margin |
| Policy | Indian authorisation, registration, binding, evidence window and restricted-area gates | Rule-by-rule tests ([INDIA.md](INDIA.md)) |
| Output | SignalTriage link trace, history CSV, Prometheus gauges, TLE export | Format tests and the SignalTriage importer |

## Try it

Extract the project and open **index.html** in a modern browser. Pick a city and press Play. Each settings change recomputes the entire two-hour history. The moving marker selects a ten-second sample. The globe shows every satellite of the shell, the ones high enough for the terminal, and the path in use. Drag it to turn it. Coastlines come from Natural Earth, and no borders are drawn.

1. Start at Pune at zero seconds. Switch off Mumbai. The next eligible path uses Hyderabad. Disable all three gateways to see a full outage.
2. Reset and compare 0 and 1 ms route tolerance. A higher tolerance retains a still-valid path when its extra propagation time is within budget.
3. Select Kochi and raise the terminal elevation mask to 35 degrees. Inspect the orange gaps and download the CSV.
4. Set the binding offset to 91 m. With 10 m uncertainty, the simulated policy blocks service. Clear the registration checkbox to see both causes.

5. Reset, choose **Expires after 1 hour** and scrub through second 3600. The model disconnects even if the previous spacecraft remains visible. The CSV includes the blocking reasons.

Changing cities in the dashboard selects another synthetic terminal with its own binding. Programmatic changes to a terminal's site without a matching boundSite fail. Grant fields and gateway availability must be explicit own properties. The default evidence interval is [0, 86400) in simulated seconds. The expired case ends it at 3600. The model rejects any ten-second sample that would straddle expiration. The longest continuous interruption spans consecutive causes even though the timeline lists them separately.

## Real shells, laser links and Starlink's scheduler

The **Constellation** panel swaps the synthetic fleet for shells taken from public FCC filings. These are the same baselines that [Hypatia](https://github.com/snkas/hypatia) uses.

| Shell | Planes × satellites | Altitude | Inclination |
|---|---|---:|---:|
| Synthetic (default) | 24 × 30 | 550 km | 53° |
| Starlink shell 1 | 72 × 22 = 1584 | 550 km | 53° |
| Kuiper 630 km | 34 × 34 = 1156 | 630 km | 51.9° |

- **Laser links** route over a +Grid of inter-satellite links, which is Hypatia's default topology. Each satellite links to its two neighbours in the same plane and to the same slot in the two adjacent planes. A multi-source Dijkstra search finds the shortest path from any satellite the terminal can see to any online Indian gateway. Only Indian gateways are used, so the controls in [INDIA.md](INDIA.md) still apply.
- **Starlink-style assignment** changes satellites only on the globally synchronised 15-second cadence that measurement studies found, at seconds 12, 27, 42 and 57 of the UTC minute ([Tanveer et al.](https://arxiv.org/abs/2307.00402), [Mohan et al.](https://arxiv.org/abs/2310.09242)). The one exception is losing the current satellite, which forces an immediate switch. Forced switches are counted separately.
- **Obstruction** blocks wedges of sky by azimuth and elevation, the way a dish's obstruction map does. The sky plot draws the serving satellite for every sample over the red blocked wedges. Samples where every visible satellite is blocked export as visibility gaps (S).

Try Kochi on Starlink shell 1, then switch off Mumbai and Hyderabad. With bent-pipe routing the terminal loses service, because no satellite sees both Kochi and Kolkata. Switch to laser links and it reconnects over one or more ISL hops, at higher latency.

~~~sh
node cli.js constellations   # regenerates constellations.csv
~~~

The run takes Mumbai and Hyderabad offline from minute 20 to minute 50. Laser links keep every site connected for all 7200 s. With bent-pipe routing, Kochi has a continuous 1800 s gap on both the synthetic and Starlink shells. The filed shells use phasing factor 1 and a synthetic epoch. Propagation delay excludes ISL switching, acquisition time and the roughly 50 ms interruption that each reconfiguration causes.

## Real satellites from CelesTrak

**Or load TLE file** reads a two-line element file, such as the Starlink or Kuiper groups that [CelesTrak](https://celestrak.org) publishes. Download the file yourself; OrbitHop never fetches anything. OrbitHop checks every line's checksum, propagates each satellite with SGP4 through the vendored [satellite.js](https://github.com/shashwatak/satellite-js) and starts the run at the newest epoch in the file. Every five minutes it propagates the whole file and keeps only satellites that could come within view of an Indian site or gateway. A test confirms this misses none. The Starlink cadence stays on UTC seconds, whichever second the file starts on. A 4408-satellite file takes about 0.6 s for the first run and 40 ms after that, because positions are cached. Laser links need a Walker shell, so they are off for TLE files.

**Export shell as TLE** writes the selected Walker shell as circular element sets aligned with OrbitHop's Earth-fixed frame, so the same constellation can be loaded in other SGP4 tools.

~~~sh
node cli.js tle starlink.txt Kochi     # Prometheus gauges for a downloaded element file
node cli.js export-tle kuiper > kuiper.tle     # optional start time, such as 2026-01-01T00:30:00Z
~~~

## Monsoon rain fade

The **Monsoon storm** panel passes a rain cell over the terminal. The rain rate rises and falls as a raised cosine between the start and end minutes. For each visible satellite, OrbitHop computes Ku-band (12 GHz, circular polarisation) attenuation on the terminal's slant path with the ITU-R P.618-13 method. Specific attenuation follows P.838-3, and rain height and terrain height come from the ITU maps (P.839-4, P.1511) at each city. A satellite whose fade exceeds the margin is unusable, so low satellites drop out first. When every visible satellite is faded, the sample is a rain outage, exported to SignalTriage as R in an orbithop-link-v2 trace.

The city option uses the rain rate that ITU-R P.837-7 expects to be exceeded 0.01% of an average year. That is 63 mm/h in Pune, 62 in Jaipur, 89 in Guwahati and 107 in Kochi.

~~~sh
node cli.js monsoon   # regenerates monsoon.csv
~~~

| Starlink shell 1, storm at the city's 0.01% rate for 60 min | 6 dB margin | 10 dB | 15 dB |
|---|---:|---:|---:|
| Pune · rain outage | 1830 s | 60 s | 0 s |
| Kochi · rain outage | 2440 s | 1780 s | 440 s |
| Guwahati · rain outage | 2230 s | 1410 s | 0 s |

P.618 predicts long-term statistics from the rain rate exceeded 0.01% of the time. Applying it to the instantaneous rate of one storm is an engineering approximation. Gateway rain, site diversity, adaptive coding and gaseous, cloud and scintillation losses are not modelled.

### Hours lost in an average year

One storm shows how an outage looks. It does not say how often it happens. For that P.618 has a statistical method: the fade exceeded for a given share of the year at a given elevation. OrbitHop inverts it to get the share of the year in which rain exceeds the margin, and averages that over every minute of the orbit, since weather does not follow the satellites. The page shows the result for the current settings.

| Hours of rain outage per year, Starlink shell 1 | 3 dB margin | 6 dB | 10 dB | 15 dB |
|---|---:|---:|---:|---:|
| Pune | 14.4 | 3.4 | 0.9 | 0.2 |
| Jaipur | 13.1 | 3.3 | 1.0 | 0.3 |
| Guwahati | 20.6 | 5.6 | 1.7 | 0.5 |
| Kochi | 37.7 | 11.8 | 3.7 | 1.1 |

A terminal in Kochi loses about four times as many hours as one in Pune at the same margin. Going from 6 to 10 dB saves Kochi eight hours a year. Moving to the highest satellite when it rains, instead of staying on the fastest path, saves 1 to 6% on the dense Starlink shell in Kochi and Jaipur and up to 25% on Kuiper's (Kochi at 15 dB), where the fastest path is often a low satellite.

~~~sh
node cli.js rainyear   # regenerates rainyear.csv, both shells, over one day of orbits
~~~

These hours count rain at the terminal alone. The method is stated for a fixed elevation and shares between 0.001% and 5% of the year, and real years differ from the average one.

## From orbital coverage to warning delivery

1. Reset the dashboard. Set the shared backhaul outage to start at minute 0 and last 10 minutes. All eligible gateways go offline for that interval. A violet underline marks the drill window on the history chart, and the path line below the globe turns orange while no route exists.
2. Choose **Download SignalTriage trace**. Open [SignalTriage](https://github.com/hemavardhanjuvvi/SignalTriage) and expand **Satellite outage comparison**. Load the JSON and keep the start minute at zero with one shared slot per minute. For a later outage choose **Start at first outage** instead.
3. Compare warning delivery with the longest successful SOS wait. Try a later outage or change the elevation mask. The models use synthetic capacity and geometric visibility, not measured throughput.

The gold strip marks samples with an eligible alternate using both a different satellite and a different gateway. The alternate with the lowest propagation time is shown and exported in the history CSV. A shared power supply, operator or ground network can still affect both paths. No capacity is reserved.

The JSON contract contains exactly three fields. **format** is orbithop-link-v1, or orbithop-link-v2 when a sample was lost to rain. **seconds** is 10, and **states** is a string of 720 samples in order from second 0. Each character describes a ten-second interval. 1 means connected, G means no gateway, P means a policy denial, S means a visibility gap (mask, obstruction or no common view) and R, in v2 only, means rain fade. Policy takes precedence. No city, position, device identifier, eligibility details or message content is exported in this file. The ordinary history CSV is a separate diagnostic report.

## Reproduce with Node.js 22

~~~sh
node --test test.js
node cli.js
node cli.js metrics
node cli.js constellations
node cli.js monsoon
npm test   # same as node --test test.js
~~~

The first command runs the tests including a comparison with the checked-in CSV. The second prints the benchmark. The third emits Prometheus text gauges for a default Pune run. No server, packages, credentials or real terminal identifiers are needed.

| Pune, simulated 2 hours | Route changes | P95 propagation RTT | Sampled connected time |
|---|---:|---:|---:|
| Fastest eligible path | 99 | 10.476 ms | 7200 s |
| Hold within 1 ms | 84 | 10.750 ms | 7200 s |
| Mumbai down for 10 min, 1 ms hold | 85 | 11.342 ms | 7200 s |

The result depends on the site. Jaipur lost 70 sampled seconds in the same gateway outage. Do not use the figures to predict commercial availability.

## Inside the model

- model.js propagates circular Walker-delta orbits over a rotating spherical Earth: the synthetic 24 × 30 shell by default, or the filed Starlink and Kuiper shells. tle.js runs SGP4 on loaded element sets. rain.js holds the ITU-R rain model. Bent-pipe links use one satellite in simultaneous view of the terminal and gateway. Laser-link mode adds +Grid ISLs.
- Both legs require at least 25 degrees elevation. The terminal can impose a stricter mask. Round-trip propagation equals twice the combined slant distance, plus any ISL path, divided by light speed. There is no modem, beam congestion, terrestrial latency, packet loss or switching delay model.
- Admission runs before route selection on every sample. A previous satellite and gateway pair can survive only if still eligible. Changes count consecutive connected samples with different pairs. Reconnection after a gap is excluded.
- Each sample represents the following ten seconds. P95 uses nearest rank on connected samples only. Outage intervals are half-open and split on cause changes. The obstructed benchmark sets a 35 degree mask. Gateway loss and restriction cases run from second 1200 through 1799. Only fastest uses zero tolerance.
- For a custom trace call run(fixture('Jaipur'),720,(p,t)=>{ if(t>=900) p.online.Mumbai=false }). The callback receives fresh inputs each step. The returned object includes rows, outages, switches, availability and p95.

## Related projects

OrbitHop is a teaching and planning lab for one question: can a fixed Indian terminal stay connected, and why not when it can't? It runs in a browser with no install. The projects below go much further in their own directions, and several informed OrbitHop.

| Project | Focus | What OrbitHop took or checks against |
|---|---|---|
| [Hypatia](https://github.com/snkas/hypatia) | Packet-level LEO simulation in ns-3 | Filed shells, +Grid ISLs, time-varying routing |
| [StarPerf](https://github.com/SpaceNetLab/StarPerf_Simulator), [StarryNet](https://github.com/SpaceNetLab/StarryNet), [OpenSN](https://github.com/OpenSN-Library/OpenSN), xeoverse | Flow-level simulation and container emulation at constellation scale | Scope comparison only |
| [satellite.js](https://github.com/shashwatak/satellite-js) | SGP4 in JavaScript | Vendored for element-set propagation |
| [ITU-Rpy](https://github.com/inigodelportillo/ITU-Rpy) | ITU-R propagation models in Python | Ported rain model and reference values |
| [starlink-grpc-tools](https://github.com/sparky8512/starlink-grpc-tools), [starlink_exporter](https://github.com/clarkzjw/starlink_exporter) | Real dish telemetry and monitoring | Obstruction map idea, Prometheus format, dish history import in SignalTriage |
| Starlink measurement studies ([Tanveer et al.](https://arxiv.org/abs/2307.00402), [Mohan et al.](https://arxiv.org/abs/2310.09242)) | Reverse-engineering the global scheduler | 15-second reconfiguration cadence |

OrbitHop builds on an earlier prototype by the author. It uses no Starlink protocol, source code or service, and has no affiliation with SpaceX, Amazon, ISRO or the ITU.

## Licence

OrbitHop is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE). Personal research, study and hobby use, and use by educational, research, charitable, public safety and government organisations, is free. Company and other commercial use needs a commercial licence; see [COMMERCIAL.md](COMMERCIAL.md). Keep the [NOTICE](NOTICE) file with every copy. Third-party components keep their MIT licences ([licenses/](licenses)). To cite OrbitHop, use [CITATION.cff](CITATION.cff). To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md).
