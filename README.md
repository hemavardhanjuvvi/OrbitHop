# Vyom · Indian LEO broadband lab

Explore how a fixed satellite terminal changes routes as spacecraft move, gateways fail or service eligibility changes. Vyom uses a synthetic constellation and no external services. It cannot provide internet access, operate a radio or establish regulatory compliance.

[Indian controls and deployment gaps](INDIA.md) · [24 benchmark runs](results.csv) · [36 constellation runs](constellations.csv) · [License](LICENSE)

## Try it

Extract the project and open **index.html** in a modern browser. Pick a city and press Play. Each settings change recomputes the entire two-hour history. The moving marker selects a ten-second sample. The path diagram is schematic.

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
- **Starlink-style assignment** changes satellites only on the globally synchronised 15-second cadence at seconds 12, 27, 42 and 57 that measurement studies found ([Tanveer et al.](https://arxiv.org/abs/2307.00402), [Mohan et al.](https://arxiv.org/abs/2310.09242)). The one exception is losing the current satellite, which forces an immediate switch. Forced switches are counted separately.
- **Obstruction** blocks wedges of sky by azimuth and elevation, the way a dish's obstruction map does. The sky plot draws the serving satellite for every sample over the red blocked wedges. Samples where every visible satellite is blocked export as visibility gaps (S).

Try Kochi on Starlink shell 1, then switch off Mumbai and Hyderabad. With bent-pipe routing the terminal loses service, because no satellite sees both Kochi and Kolkata. Switch to laser links and it reconnects over one or more ISL hops, at higher latency.

~~~sh
node cli.js constellations   # regenerates constellations.csv
~~~

The run takes Mumbai and Hyderabad offline from minute 20 to minute 50. Laser links keep every site connected for all 7200 s. With bent-pipe routing, Kochi has a continuous 1800 s gap on both the synthetic and Starlink shells. The real shells use phasing factor 1 and a synthetic epoch, not live TLEs. Propagation delay excludes ISL switching, acquisition time and the roughly 50 ms interruption that each reconfiguration causes.

## From orbital coverage to warning delivery

1. Reset the dashboard. Set the shared backhaul outage to start at minute 0 and last 10 minutes. All eligible gateways go offline for that interval. A violet underline marks the drill window on the history chart, and the path diagram turns dashed while no route exists.
2. Choose **Download Kavach trace**. Open [Kavach](https://github.com/hemu171/Kavach) and expand **Satellite outage comparison**. Load the JSON and keep the start minute at zero with one shared slot per minute. For a later outage choose **Start at first outage** instead.
3. Compare warning delivery with the longest successful SOS wait. Try a later outage or change the elevation mask. The models use synthetic capacity and geometric visibility, not measured throughput.

The gold strip marks samples with an eligible alternate using both a different satellite and a different gateway. The alternate with the lowest propagation time is shown and exported in the history CSV. A shared power supply, operator or ground network can still affect both paths. No capacity is reserved.

The JSON contract contains exactly three fields. **format** is vyom-link-v1, **seconds** is 10, and **states** is a string of 720 samples in order from second 0. Each character describes a ten-second interval. 1 means connected, G means no gateway, P means a policy denial and S means a visibility gap. Policy takes precedence. No city, position, device identifier, eligibility details or message content is exported in this file. The ordinary history CSV is a separate diagnostic report.

## Reproduce with Node.js 22

~~~sh
node --test test.js
node cli.js
node cli.js metrics
node cli.js constellations
~~~

The first command runs the tests including a comparison with the checked-in CSV. The second prints the benchmark. The third emits Prometheus text gauges for a default Pune run. No server, packages, credentials or real terminal identifiers are needed.

| Pune, simulated 2 hours | Route changes | P95 propagation RTT | Sampled connected time |
|---|---:|---:|---:|
| Fastest eligible path | 99 | 10.476 ms | 7200 s |
| Hold within 1 ms | 84 | 10.750 ms | 7200 s |
| Mumbai down for 10 min, 1 ms hold | 85 | 11.342 ms | 7200 s |

The result depends on the site. Jaipur lost 70 sampled seconds in the same gateway outage. Do not use the figures to predict commercial availability.

## Inside the model

- model.js propagates circular Walker-delta orbits over a rotating spherical Earth: the synthetic 24 × 30 shell by default, or the filed Starlink and Kuiper shells. Bent-pipe links use one satellite in simultaneous view of the terminal and gateway. Laser-link mode adds +Grid ISLs.
- Both legs require at least 25 degrees elevation. The terminal can impose a stricter mask. Round-trip propagation equals twice the combined slant distance divided by light speed. There is no modem, rain fade, beam congestion, terrestrial latency, packet loss or switching delay model.
- Admission runs before route selection on every sample. A previous satellite and gateway pair can survive only if still eligible. Changes count consecutive connected samples with different pairs. Reconnection after a gap is excluded.
- Each sample represents the following ten seconds. P95 uses nearest rank on connected samples only. Outage intervals are half-open and split on cause changes. The obstructed benchmark sets a 35 degree mask. Gateway loss and restriction cases run from second 1200 through 1799. Only fastest uses zero tolerance.
- For a custom trace call run(fixture('Jaipur'),720,(p,t)=>{ if(t>=900) p.online.Mumbai=false }). The callback receives fresh inputs each step. The returned object includes rows, outages, switches, availability and p95.

## Design references

[Hypatia](https://github.com/snkas/hypatia) informed the filed shells, +Grid ISLs and time-varying routing. Community [Starlink gRPC tools](https://github.com/sparky8512/starlink-grpc-tools) informed the obstruction map and the separation of current status and history. Starlink measurement papers informed the 15-second scheduler. [Starlink exporter](https://github.com/clarkzjw/starlink_exporter) informed the monitoring format. Vyom builds on the author's VyomLink prototype. It uses no Starlink protocol, source code, service or affiliation.

Source-available for independent noncommercial use under the [Vyom Community License](LICENSE). Company use requires prior written permission. Contributions should include synthetic test cases and no real subscriber or operational data.
