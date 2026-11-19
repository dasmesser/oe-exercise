# Outcome Engineer exercise

Live application: [https://oei-candidate-r1455819325.onebrief-interviews.workers.dev/](https://oei-candidate-r1455819325.onebrief-interviews.workers.dev/)

## Your role

This exercise requires your judgment. You will be evaluated on the decisions
you make, how well they serve your chosen user, and the evidence you use to
trust the result. A working application alone does not demonstrate that.

AI assistance is welcome. You must choose the product direction, interface,
implementation approach, and what to verify. Asking an agent to complete the
brief and accepting its defaults leaves us unable to assess those skills. You
should be able to explain consequential parts of the submitted work and reason
through a changed requirement in the follow-up.

## Assignment

Build the first useful version of a system for receiving and processing
operational requests.

Choose one request type, its submitters, and the operators responsible for the
outcome. Fast acknowledgment and fast completion may require different
guarantees. Decide which mistake would be most costly in your context and what
the system is allowed to promise at each point in the workflow.

People submit requests and operators move them through an operational process.
Submissions or processing attempts may be repeated, retried, or fail partway
through. The team needs trustworthy status and enough history to diagnose what
happened.

Choose the boundary between automated behavior and operator judgment. Deliver
a useful release and demonstrate one repeated or partially failed request,
including how an operator decides what to do next. A simulated external step
is acceptable if it is clearly identified. Explain the reliability or
operational cost you accepted to keep the release small, and when that choice
would stop being appropriate.

## Before implementation

Choose a concrete user and situation for the assignment. In your own words,
add a short note to this README describing the outcome you will prioritize,
the competing need you will compromise, and what you will leave out. Explain
your intended interaction design and technical approach, including a plausible
alternative and why you prefer your choice for this situation.

Keep it to a few sentences and commit the note before implementation. AI may
help you explore alternatives, but write the note yourself. You do not need
interviewer approval to proceed. This is an initial position you can revise
when evidence changes it, not a promise to defend your first idea at all costs.

## Starting point

This repository intentionally contains only a deployable Cloudflare Worker and
small stubs required by its optional pre-bound services. You may replace its
application code and choose any language, framework, libraries, architecture,
storage, and development process that fit the assignment.

`worker.mjs` proves that deployment works. It is not a recommendation to keep
the application in one file or use plain JavaScript. A framework, a typed
language, and a build step are all available choices. Keeping the initial
approach is also valid when you can explain its fit and costs. Make the choice
yourself rather than inheriting it from the starter or an agent.

Run the initial Worker locally with:

```sh
npx --yes wrangler@4.110.0 dev
```

You do not need a Cloudflare account or dashboard access. Changes reaching
`main` deploy automatically. If your project requires installation or
compilation, add a root `build.sh`. The deployment system runs `sh ./build.sh`
before Wrangler deploys the Worker.

Write `build.sh` for `sh` and use `set -eu`. Do not use `set -o pipefail` or
`set -euo pipefail`; the build shell rejects them with
`set: Illegal option -o pipefail`. A Bash shebang does not override the explicit
`sh` invocation, so avoid other Bash-only syntax too.

## Ready-to-use platform capabilities

You do not have Cloudflare dashboard or account access. The following resources
are already created, bound, and deployed for this repository:

| Binding | Capability |
| --- | --- |
| `env.DB` | D1 SQL database |
| `env.KV` | KV namespace |
| `env.BUCKET` | R2 object bucket |
| `env.DURABLE_OBJECT` | SQLite-backed Durable Object namespace |
| `env.QUEUE` | Queue producer; the Worker is also its consumer |
| `env.WORKFLOW` | Durable Workflow |

Use any, all, or none of them. Their fixed resource names and identifiers are in
`wrangler.jsonc`; do not create, rename, or bind Cloudflare resources. The
Durable Object, Workflow, and Queue stubs in `worker.mjs` keep the initial
deployment valid and may be adapted if you use those capabilities.

`DB` starts empty so the repository does not assume a product schema. If you use
it, initialize the schema from application code. Do not rely on remote Wrangler
commands or any workflow that asks for Cloudflare login.

Local Wrangler provides local versions of every supplied binding. Other
Cloudflare products are unavailable because candidates cannot create resources
or bindings. Cloudflare-specific sophistication receives no inherent credit.

`AGENTS.md` gives coding agents the repository and deployment contract.

## While building

Personally use the main workflow and choose a check that could expose a wrong
assumption in your design. Inspect the actual behavior and results. An agent's
summary that everything works is not verification.

Keep the decision note accurate as you learn. Record an important choice you
changed or deliberately kept, the evidence behind it, and any remaining
uncertainty. You do not need to manufacture a mistake or reject a sound AI
suggestion to demonstrate judgment.

## Time and handoff

Plan for about **two hours total**, including planning, implementation,
verification, and the handoff. That's roughly the effort we expect this exercise
to take, and you can spread it across multiple sessions. The timing is flexible;
we don't expect you to spend substantially longer or finish every part of the
problem. A focused, partial result with an honest handoff is welcome.
Leave the intended submission on `main`.

Write the final message yourself, in your own words. Include the final commit
SHA and how to try the result. Tell us what you personally observed working,
what failed or remains unverified, and how a consequential decision affected
the outcome. If you used AI, explain where it helped and how you checked its
work. Do not ask an agent to compose your handoff or invent your rationale.
Plain, concise notes are enough; polished prose is unnecessary.

We assess whether your product, interface, and engineering choices fit the
problem and whether you understand their consequences. Novelty, a particular
framework or visual style, code volume, Cloudflare product count, and extra
process receive no inherent credit.

## System description

I will create a system with the following characteristics:
- The system will have 2 types of users: command and team leader, TL for short.
- This system displays a grid of the area of operations, it is gridded with thin black lines and gray background.
- This system receives constant updates (every 30s) from the location of TL and reports it all to command as color-coded letters in the grid, a letter corresponds to the first letter of the team name
- TLs can also see the locations of each other, but only if authorized by command, by default they can only see their own location in the grid, along with their team name.
- The system assumes 8 teams in the operation: Alpha, Bravo, Charlie, Delta, Echo, Foxtrot, Golf, Hotel.
- Command can see the team's preview of any team sees it and authorize a team to be able to see another team location and also restrict its access. Command cannot restrict a team from seeing their own location.
- At some point command may deem mission complete and all systems are turned off, it stops transmitting locations and stops accepting locations
- If a system stops reporting location for 2m (missed the last 4 reports), they will also stop receiving all other team location updates they have access to, as that could mean they are compromised. ALso, other teams will lose visibility over a missing terminal, even if rpeviously granted. Command cannot grant visibility to a missing terminal. A missing terminal is considered a terminal state, in V1 of this application there is no comming back from this.
- In a V2 of this application we would handle what to do if a dormant terminal comes back online or add a "last known location" for a team

Outcome to prioritize: Accuracy in the reporting of positions and the security of the mision as a whole

Competeing needs to prioritize: If a terminal stops reporting it could well mean the team is in problems an dcutting them off from information may further risk them, but the system will prioritize the operation's security over the safety of a team.

What to leave out: 
- Team sign-up or variable names. There will always be 8 teams, those teams will always carry the same name. 
- The terrain background will not accuratelly reflect any environment.

Interactive design: command will be able to grant visibility to a team on another team's location or restric it, the system is also able to oevrride command's permissions and stop sending info to a team.

Technical approach: I will focus on the application and its functionality as described, naturally all sorts of extensibility and flexibility can be added, but that will not be prioritized. The database will be optimized for order and ease of querying, not for extensibility and high-performance. We will use typescript with reusable components, as we will have to create 9 boards: 1 for command, and 1 for each of the 8 teams. I will create test terminals to update the board as I test the application and playwright E2E tests.

Alternative: I could make the application resemble a much more mature product, with a database with perfect cardinality, but this would add nothing to the app and just slow me down.