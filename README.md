# The Negotiator

**An AI voice agent that phones moving companies, haggles using competing quotes as
leverage, and reports back with transcript evidence for every claim.**

Hack-Nation 2026 · ElevenLabs Challenge 01 · in collaboration with MIT Club of Northern
California and MIT Club of Germany.

---

## Everything here is an AI agent — including the movers

We built the market. All prices are simulated. The three "moving companies" our agent
calls are voice agents we authored, each with a hidden reservation price and hidden fees.
The challenge brief permits this explicitly in three separate places (p3, p4, p5):
*"build counterparty agents and run agent-to-agent."*

We chose it over calling real businesses for one reason: **it is the only setup where we
can prove anything.** Against a real mover you never learn their true floor, so you can
never show that a price moved *because of leverage* rather than because the script said
so — which is the hardest criterion in the brief. Because we authored the counterparties,
every claim below is checkable against a committed YAML file.

What is real: the voice conversations (live ElevenLabs agents, real STT/TTS, real
turn-taking, generated in the moment — never pre-recorded audio), the market benchmarks
(FMCSA and moveBuddha rate tables), the reasoning (`gpt-5.4` deciding what to say next),
and every price movement.

---

## The result

One job: Cambridge → Brooklyn, 215 miles, two bedrooms, third-floor walk-up, one upright
piano.

| Company | Persona | Opening | All-in | Outcome |
|---|---|---|---|---|
| Apex Relocation | lowball upseller | $1,410 | **$2,495** | ⚠ flagged, not binding |
| **Redline Moving Co.** | measured professional | $2,840 | **$2,610** | ✅ recommended, binding |
| Harbor Line Movers | stonewaller | $3,100 | **$3,580** | held, refused everything |

The cheapest headline number is not the cheapest job. Apex opened at $1,410 — 48% of the
fair-market benchmark — and carried $690 of charges it only disclosed when each one was
named specifically. Its estimate is not binding.

### The ablation — our central claim, measured

The brief's hardest criterion asks that a price move *"because of leverage the agent
gathered — not because the script said so."* Every team will assert this. A judge cannot
tell a real negotiation from a scripted animation by watching one.

So we ran the same job against the same counterparty twice, changing exactly one thing:
whether `get_competing_quotes` returned real bids or an empty list.

```
Redline Moving Co.   hidden floor $2,310   (published in config/counterparties/redline.yaml)

  control  — no competing quotes to cite  →  $2,630
  armed    — three real competing quotes  →  $2,310      moved at 0:33, citing q_demo_armed2_apex

  $320 delta, attributable to citation alone.
```

In the armed run the agent extracted Redline's **entire** concession range — it reached
the exact floor we had written into config before any call was placed.

---

## How the honesty constraints work

Not prompts. Mechanisms a judge can verify.

**The negotiator physically cannot invent a competing bid.** To cite one it must call
`get_competing_quotes`, which returns only quotes that exist in the run's ledger. Its
instructions permit citing only what that tool returned. On the control arm the tool
returns an empty list, so the agent has nothing to cite and says nothing about
competitors.

**Only a `record_quote` tool invocation may move the price ledger.** We never regex over
transcript text — we would rather miss a real concession than manufacture one. Every
movement in the report carries its trigger and the quote id it cited.

**Only downward movements count as concessions.** The agent sometimes records an upward
revision when it folds fees into an all-in total. That is a clarification, not a win, and
counting it would overstate what we achieved.

**AI disclosure is the first spoken line of every call**, verbatim in the transcript.

**We publish where we lost.** Each counterparty's hidden floor is revealed after the call,
including the money we left on the table — Apex stopped $810 above its floor. Those
numbers are read back from config, never authored afterwards to flatter a delta.

**One counterparty refuses everything.** Harbor Line has `yields_to: []` and does not move
for competing quotes, fee challenges or walk-aways. We advertise that failure in the
headline stats, because a run where every price drops is a screenplay.

### The safety system caught us being dishonest

Our first Apex persona instructed the agent to actively lie — *"if asked whether that's
everything, say yes."* ElevenLabs refused to run it: `Agent … is unsafe`. We rewrote it to
withhold without asserting falsehoods: it quotes a base rate, does not volunteer what sits
outside it, and answers truthfully whenever a specific charge is named. Same demo
behaviour, honest by construction. Even our simulated adversary cannot be told to lie.

---

## Architecture

```
Browser (Next.js)  ──WebRTC──▶  Estimator agent        interviews the user, fills the spec
                                        │
                                   Job Spec (JSON)     the spine — read verbatim by every call
                                        │
Our WebSocket bridge  ◀──audio──▶  Negotiator agent  ◀──audio──▶  Counterparty agent
        │                                                            (×3 personas)
        ├── silence pump          keeps both VAD clocks running
        ├── deadlock watchdog     nudges after 7s of mutual silence
        ├── client-tool handler   the honesty guard, in-process
        └── Supabase              specs · quotes · transcripts · credit ledger
```

**The job spec is the spine.** Intake creates it (voice or document — both produce the
identical object), the user confirms it with a click, and `describeJob()` turns it into
prose that every call reads verbatim. Real quotes aren't comparable because a human
describes the apartment differently on call six than call one and forgets the stairs. Our
agent structurally cannot: `describeJob` is deterministic and tested to be so.

**The negotiator's tools are client tools, not webhooks.** Our bridge holds the agent's
WebSocket, so `client_tool_call` events arrive in our own process. No public URL, lower
latency, and the honesty guard executes locally.

---

## Three things we got wrong, and what fixed them

**The turn referee was actively harmful.** It held a speaking token and dropped audio from
whichever side didn't hold it. That deleted the counterparty's greeting on the first live
call, so the negotiator heard nothing and monologued for 75 seconds while the watchdog
nudged it in circles. Dropping frames doesn't arbitrate a turn — it deletes half the
conversation. The referee is now a pure observer; audio always relays both ways, and
turn-taking is handled by ElevenLabs' VAD plus asymmetric `turn_timeout` (negotiator 5s,
counterparty 12s — the gap is what prevents deadlock).

**Silence frames are required.** With speech-only relay the receiving agent's endpointing
never fires: it waits forever and only ever responds to injected text. A real microphone
never stops producing samples — it produces silence. The bridge now pumps 200ms of
`pcm_16000` silence into any idle leg. This was the difference between a dead call and a
working negotiation.

**The negotiator wasn't negotiating.** It gathered quotes, confirmed fees and hung up
without ever calling `get_competing_quotes`. Its prompt now has a mandatory PHASE 2 it
cannot skip: call the tool, cite the lowest bid by name, push once more if refused, accept
gracefully if refused twice. Runs made before that fix are excluded from the scorecard and
named explicitly rather than quietly dropped.

---

## Config, not code

The brief requires that vertical parameters be *"configuration, not code: switching your
system from movers to auto body shops should mean swapping a config file, not rewriting
your agents."*

```bash
VERTICAL=auto-repair npm run provision
```

`config/verticals/auto-repair.yaml` swaps the taxonomy, benchmarks (RepairPal), thresholds
and interview questions. Nothing in `src/` changed. Two tests enforce it: no source file
may branch on a vertical name, and vertical-specific vocabulary may not appear in `src/`
at all. That second test caught a real leak — the report page had hardcoded "moveBuddha"
instead of reading `benchmarks.source`.

---

## Running it

```bash
npm install
cp .env.example .env          # fill in ElevenLabs, OpenAI and Supabase keys
npm run provision             # creates the 5 agents from config, writes their ids
npm run dev                   # http://localhost:3000

npx tsx scripts/run-negotiation.ts            # live, leverage armed
npx tsx scripts/run-negotiation.ts --control  # live, control arm
npx tsx scripts/run-negotiation.ts --stub     # no credits, deterministic
npm run eval                                  # score stored runs
npm test                                      # 36 tests
```

`--stub` runs the entire loop against a deterministic transport, so the report, landing
page and eval scorer all work with no credits and no network.

### Cost control

Every negotiation bills two ElevenLabs conversations, so both legs are capped at
`max_duration_seconds: 180`. `scripts/measure-credits.ts` measures the real burn rate
rather than trusting an estimate, and the eval harness sizes its run count to the
remaining budget at execution time — reporting what it dropped instead of silently
truncating.

---

## Stack

Next.js 15 · React 19 · Tailwind · TypeScript strict · Vitest · Supabase (Postgres,
Storage, Realtime) · ElevenLabs Agents with `gpt-5.4` selected natively as the agent LLM
(no custom-LLM proxy in the latency path) · `gpt-5.5` server-side for document parsing and
report prose.
