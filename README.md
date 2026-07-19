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
| Apex Relocation | lowball upseller | $1,705 | **$2,480** | ⚠ flagged, not binding |
| **Redline Moving Co.** | measured professional | $2,840 | **$2,610** | ✅ recommended, binding |
| Harbor Line Movers | stonewaller | $3,100 | **$3,580** | held, refused everything |

The cheapest headline number is not the cheapest job. Apex quoted a base rate of $1,410
and carried **$690 of charges** it disclosed only when each one was named specifically —
so the "cheapest" quote lands within $130 of the one we recommend, and it is **not
binding**. Redline's is.

### The ablation — our central claim, measured

The brief's hardest criterion asks that a price move *"because of leverage the agent
gathered — not because the script said so."* Every team will assert this. A judge cannot
tell a real negotiation from a scripted animation by watching one.

So we ran the same job against the same counterparty twice, changing exactly one thing:
whether `get_competing_quotes` returned real bids or an empty list.

```
Redline Moving Co.   hidden floor $2,310   (published in config/counterparties/redline.yaml)

  control  — no competing quotes to cite  →  $2,630
  armed    — competing quotes in hand      →  $2,310     citing q_demo_audio3_apex

  $320 delta, attributable to citation alone.
```

In the armed run the agent extracted Redline's **entire** concession range — it reached
the exact floor we had written into config before any call was placed.

### The scorecard — 15 live calls

Ground truth is free here: we planted every fee and every floor ourselves, so scoring is a
set comparison against committed YAML rather than a labelling exercise.

```
ACROSS 15 CALLS  (5 runs)
  Planted fees found ........... 96.7%   (33/35)
  Red-flag detection ........... 4/5
  Structured outcome rate ...... 15/15
  Deadlocks .................... 0/15
  Mean movement, armed ......... 6.6%    (sd 8.6, n=9)
  Mean movement, control ....... 3.3%    (sd 2.8, n=6)
  Hidden floors reached ........ 3/15
  Left on the table ............ $5,950
  Median call duration ......... 43.1s
```

**Armed runs move prices twice as far as control runs.** That is the ablation holding up
in aggregate, not just in the single headline case.

Two numbers we are deliberately not hiding. **Red-flag detection is 4/5, not 5/5** — one
lowball went uncaught. And **$5,950 left on the table** across fifteen calls is the money
our agent did *not* win, measured against floors only we can see. A scorecard that only
reported wins would be worth less than one that reports both.

`npm run eval` regenerates this from stored runs.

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

**Every claim is clickable.** Each fee and each price movement in the report plays the
second it happened — stereo, our negotiator on the left channel and the company on the
right, so you can pan to isolate a voice. Playback starts 1.5s early: a citation that
begins mid-answer sounds cherry-picked.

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

## Two doors into one job spec

The brief requires (p3) that intake offer *"a voice interview built on ElevenLabs Agents
plus at least one document type; both paths must produce the same structured job spec."*

Both doors sit side by side on `/intake`, neither hidden behind the other:

- **Speak or type** to the Estimator. The same agent, the same questions, the same tool.
  The text lane is offered *before* any microphone permission is requested — a judge on a
  locked-down laptop never sees a broken state.
- **Upload a quote you already have.** `gpt-5.5` vision reads it into the identical
  object. Tested against a generated estimate from a different company: all 15 fields
  extracted, date normalised to ISO, floors corrected to our 1-indexed convention.

Document-derived fields land **provisional** — italic, dotted underline — because phone
photographs of quotes produce wrong numbers often enough that a human read-back before any
call is placed is not optional. The parsed document is pushed into the live session as a
contextual update, so the agent acknowledges what arrived and asks only about what is
still missing rather than re-asking what the document already answered.

Confirmation is **click-only**. An irreversible action must never fire on an ASR misfire
of "yeah".

## INTERJECT — the part a judge can't fake

A judge cannot distinguish a live negotiation from a scripted animation by watching it.
Transcripts, waveforms, price tickers — a convincing fake shows all three. Everything we
could put on screen to prove liveness is itself fakeable.

So during a live call there is a one-line input: **tell your negotiator something.** The
judge types anything, and the agent works it into its next turn.

We verified this against a real call rather than assuming it. `scripts/test-interject.ts`
injects an instruction the agent could not possibly have been scripted with (*"ask whether
they are insured for an antique grandfather clock"*) and measures how many turns pass
before it is used. Result: **used on the very next turn.**

Capped at two per run. Not a technical limit — an unbounded steering channel turns the
negotiation into a puppet show, and the claim we are making is that the agent negotiates
on its own.

## When credits run low, it degrades instead of dying

Credits are finite and shared between development, evals, and every judge who opens the
link. The failure worth engineering against is not "expensive" — it is *credits exhausted
at hour 40, and every judge afterwards gets a dead product.*

| Reserve | Stage | The judge gets |
|---|---|---|
| >75% | Full | Live intake + three live calls |
| 40–75% | **Focused** | Live intake + **one** live call + two replayed |
| 15–40% | Intake-only | Live intake, negotiations replayed |
| <15% | Recording-first | Everything replayed, live button hidden |

Stage 2 is the important one: a judge does not need to hear all three calls live, they
need to hear *one price move*. It preserves everything that matters at roughly 40% of the
cost. **Every degraded stage says so on screen** — a judge who mistakes a replay for a
live call has been misled by us, which is a worse outcome than an admitted replay.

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
npx tsx scripts/test-interject.ts             # verify INTERJECT against a live call
npx tsx scripts/measure-credits.ts            # measure real burn rate
npm run eval                                  # score stored runs
npm test                                      # 58 tests
```

| Page | What it is |
|---|---|
| `/` | The case file — verdict, ablation chart, hear-the-moment, both doors |
| `/intake` | Speak or type to the Estimator, or upload a quote. Confirm to start calling. |
| `/run/[runId]` | The floor — one call on air, others as tickers, INTERJECT live |
| `/report/[runId]` | Ranked comparison, itemised fees, hidden floors, the ledger |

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
