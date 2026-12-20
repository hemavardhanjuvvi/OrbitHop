# India · fixed satellite broadband review

Scope as of 18 December 2026: a proposed new authorised entity using a satellite network for fixed internet access. Confirm actual operator category, commencement, amendments, directions and individual grant conditions with Indian telecom counsel and the authorities. All deployment gates remain open.

Primary reference: [DoT Principal Telecommunication Services Rules, Chapter VII, rules 58–62](https://www.dot.gov.in/static/uploads/2026/06/6704a393ec87b537a9de49f30eda4d2d.pdf#page=53). See the [DoT authorisation portal](https://eservices.dot.gov.in/authorisation-portal). These notes are selective and do not confer permission.

| Provision | Simulation | Evidence or work needed before deployment |
|---|---|---|
| 58–59 · scope, permission and Indian gateways | Mock permission flag and fixed Indian hub catalogue | Determine service authorisation, confirm space segment and IN-SPACe applicability, approved gateway for each capacity, permission conditions, change control and incident reports |
| 60 · routing | Only Indian gateways. Bent pipe by default, with no terminal-to-terminal path. The optional laser-link mode still exits only at an Indian gateway, but its satellite-to-satellite hops can pass over other countries and are not checked against any rule | Prove Indian gateway traversal in both directions, prevent foreign gateway transit and overseas mirroring, confirm whether and how inter-satellite routing is permitted, implement required real-time verification and interference testing |
| 59(6), 61 · spectrum and rollout | Separate spectrum flag | Verify spectrum assignment, frequency and site clearances, rollout milestones, registration and inspection evidence against actual grant |
| 62(1–4) · security and operations | India operations flag only | Verify domestic gateway and terminal control facilities, permitted services and required security demonstrations under rule 34 including identifier and geographic capabilities. No interception, monitoring or content collection is implemented |
| 62(5–10) · registration and reporting | Reject missing registration, including simulated attempts. Reason retained in the model only | Verify lawful terminal provenance, registration including foreign visitors, operator records, reporting of unregistered attempts with required details and authorised directions. No portal submission is made |
| 62(11) · location integrity | Fail if integrity assertion is missing | Establish trusted positioning, detection, investigation and reporting of spoofing devices |
| 62(12–14) · stationary terminal binding | Require approved premises and nonnegative offset plus uncertainty at most 100 m | Validate surveyed binding, accuracy and written approval before relocation. Discontinue unauthorised attempts. Require a controlled reinstatement process |
| 62(15–16) · restricted areas and positioning | Recheck clearance every step, independent of traffic | Obtain official rule 35 area data and updates. Enforce discontinuation even when idle. Verify applicable Indian navigation directions and deadlines |

The 100 m sum is a conservative simulation choice for the specified binding accuracy. It gives no permission to move a terminal. City names do not prove a location, legal routing or an authorised site. Ticking a box cannot verify a grant. No restricted-area coordinates or real identifiers are distributed.

## Engineering release gates

1. Replace browser flags with independent gateway enforcement, hardware-backed device authentication, signed expiring policy, trusted time, revocation and stale-data denial. Test hardware failure, rollback and recovery.
2. Trace real traffic through approved gateways and interconnects. Validate link budgets, equipment certification, RF safety, weather and power resilience with an authorised partner before any radiating trial.
3. Review telecom cybersecurity, applicable CERT-In and data protection duties, purpose-specific retention and deletion, user notices and incident response. Separate protected identity records from aggregate monitoring. Require scoped, audited access and independent oversight consistent with applicable legal directions.
4. Conduct external security review and regulator acceptance testing. Preserve evidence of each applicable approval. This repository contains only simulation data and cannot replace any of those steps.

## Evidence boundary

The simulation checks city binding, explicit fields and the full sample window. No grant signature, site survey, device identity or trusted time source is verified. Synthetic expiry times and city names are test fixtures. A new dashboard scenario can recreate its own assertions. No decision from this tool is suitable for a live terminal.
