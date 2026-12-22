# model roles

Roles travel with the pattern collection; concrete ids are machine-local facts. Update the right
column per machine, keep the role names stable — patterns reference **roles only**.

## the roster (re-picked 2026-11-10)

mat, 2026-11-10: *«for the models used, adapt pat to use these as main models:
platform.deepseek.com:deepseek-v4.1-flash, glm-5.3-flash, tencent/hy4, gemini-3.8-flash. avoid:
kimi-3.1, claude-*: inactive plan»*. Five routes, four models — deepseek appears twice because its
two routes are priced differently and one of them is the only one with no third party in the path.

Prices are USD per million tokens, `in / out`, read **2026-11-10** from the source that owns them —
OpenRouter's `/api/v1/models/<id>/endpoints` and DeepSeek's own pricing page. The local catalog
(`~/.pi/agent/models-store.json`) records the floor, usually a quantized host: a number taken from it
is a lower bound, not a cost. Read `## price is a triple` before quoting any of this.

| id | ctx | in / out (host actually routed) | what it is first at | role |
|---|---|---|---|---|
| `deepseek-official/deepseek-flash` | 1 M | peak 0.30 / 1.20 · off-peak 0.15 / 0.60 · cache-hit 0.003–0.006 | no third party in the path and no quantization lottery — DeepSeek V4.1 Flash as platform.deepseek.com serves it | `base` / `main` on this machine |
| `openrouter/deepseek/deepseek-v4.1-flash` | 1.05 M | routed fp8 ≈ 0.103 / 0.6; floor 0.006 / 0.5 on fp4 | the same model when the direct route is at peak, down, or the turn is output-heavy | `base` fallback |
| `openrouter/z-ai/glm-5.3-flash` | 1.05 M | 0.034–0.06 / 0.083–0.3 across hosts | near-free verdicts at 1 M — the cheapest review pass and tie-breaker anywhere | `judge` · `review` (cheap) · `hetero` |
| `openrouter/tencent/hy4-preview` | 262 k bf16 · 1 M fp8/fp4 | 0.834 / 2.501 on every host | the largest judgement available at 1 M under a fourth lab; strong multi-step and agentic turns | `deep` · `agent` |
| `openrouter/google/gemini-3.8-flash` | 1.05 M | 0.375 / 1.875 flex · 0.75 / 3.75 standard | the non-OpenAI, non-Chinese-lab frontier read, with native tool calling | `review` (high stakes) · `agent` fallback · `hetero` |

**Not on the roster, with reasons.** `moonshotai/kimi-k3.1-pro` and every `anthropic/claude-*` route
are **avoided by decision** (2026-11-10): the Claude plan is inactive and kimi is out. They stay in
the harness catalog, never in a role. `qwen/qwen3.7-flash` (0.030 / 0.130) was the cheapest output
lane; glm-5.3-flash is within 2× on output and 1 M for the same input price, so the fifth route bought
nothing. `xiaomi/mimo-v2.6-pro` and `openai/gpt-6.1-terra` were `deep` picks under the old price
spread; hy4 is stronger at 1 M for less. `openai/gpt-6.1-sol` (1 / 5) loses to hy4 on judgement and
to gemini-3.8-flash on the tool loop. `z-ai/glm-5.3` (full) is the same lab and context as the flash
at ten times the output price. `google/gemini-4-argon` is superseded by 3.8-flash (a fifth of the
price, same context). `minimax/minimax-m3.1-flash` stays reserved: it enters `hetero` only when a
swarm needs a fourth distinct lab.

## price is a triple: (id, route, quantization)

A model id has no price. Measured on 2026-11-10:

- **Route.** DeepSeek's own `deepseek-flash` is 0.30 / 1.20 at peak and 0.15 / 0.60 off-peak (peak is
  01:00–04:00 and 06:00–10:00 UTC, Mon–Fri — 09:00–12:00 in Madrid). The same model on OpenRouter
  routes to fp8 hosts at ≈ 0.103 / 0.6. Neither number is the other's footnote.
- **Quantization.** `deepseek-v4.1-flash` runs from fp4 at 0.006 / 0.5 to fp8 at 0.103 / 0.6; the
  request that actually ran on 2026-11-03 went to an fp8 host. `tencent/hy4-preview` prices the same
  on every host but its context is 262 k on bf16 and 1 M on fp8/fp4, so the host decides whether a
  long turn fits at all.
- **Endpoint count.** A one-lab model (`glm-5.3-flash`: forty endpoints) has forty prices, and the
  cheapest is not the one you would pick. Read the endpoint list before a big batch, price the
  **host** you will land on, and do not pin hosts to "fix" it — default routing already lands on a
  sane host, and a pin buys nothing today while adding a failure mode for tomorrow.

Two numbers that decide a swarm: cache-read on the direct route is 0.003 off-peak / 0.006 peak against
0.005–0.008 through OpenRouter — inside the noise for a prefix-cached swarm, so route by price and
availability, not by cache. And a floor is not an average: quoting `deepseek-flash` at the catalog's
0.035 understates the input side of a real turn by 3×.

## role table

| role | job | never | pick today (this machine) |
|---|---|---|---|
| `base` / `main` | cheap agentic loop, swarm workhorse | — | **deepseek 4.1 flash**: `deepseek-official/deepseek-flash` (this harness's default) · `openrouter/deepseek/deepseek-v4.1-flash` when DeepSeek is at peak, down, or output-heavy |
| `deep` | plans, architecture, long synthesis | auto-fallback to it | `openrouter/tencent/hy4-preview` (default; 1 M on fp8) · `openrouter/google/gemini-3.8-flash` (when the plan is the deliverable and tool use is part of it) |
| `agent` | hard agentic turns, tool-heavy | — | `openrouter/tencent/hy4-preview` · `openrouter/google/gemini-3.8-flash` (native tools) · `base` for bounded loops |
| `code` | bounded implementation chunks | — | `base` (deepseek 4.1) first; hy4 only if the chunk is dense |
| `review` | adversarial pass | **same model family as the author** | author=deepseek → `z-ai/glm-5.3-flash` (cheap pass) · `google/gemini-3.8-flash` (non-Chinese-lab, high stakes) · `tencent/hy4-preview` (when the cheap reviews disagree) |
| `judge` | cheap tie-breaker / scorer | the models being judged | `z-ai/glm-5.3-flash`, else `base` |
| `hetero` | swarm diversity slot | repeating one family | rotate `glm-5.3-flash`, `gemini-3.8-flash`, `hy4-preview`; `minimax-m3.1-flash` only for a fourth lab |

Generation note: the roster is **four models and five routes** because each is first at something a
role needs — a direct path, a near-free verdict, a 1 M judgement, a different lab's frontier read. A
roster of near-equals gets picked by vibe; adding a sixth pick must name the role it wins.

## the DSH projection (one root per session)

Roles are portable; a harness gets a projection. For DSH that is `routes/dsh.json` — the same roster
as provider/model routes, in role order, each entry carrying what it is for and a `status` when the
installed catalog cannot serve it. It is the only place a DSH route is declared, and nothing outside
it is dispatchable.

`node bin/dsh-model-set.mjs` has three commands:

- `check` — every route is real here: the pi-ai catalog, the profile patch for hand-declared routes,
  or the direct DeepSeek adapter. It fails on a missing route and on drift between this file and the
  allow-list installed in `~/.dsh/profiles/web/cordis.patch.yml`.
- `emit` — prints the `allowedModels` block for `subagent-model-selection-settings`, the harness-side
  delegation allow-list. Re-emit it after editing a role; `check` then proves the two agree.
- `audit [--date YYYY-MM-DD | --since YYYY-MM-DD]` — reads `$DSH_HOME/sessions` and fails on a DSH
  dispatch outside the set **and** on a bash call into another LLM harness. An agent that shells out
  to `pi` leaves DSH's model governance entirely; one root per session, and a stalled route is
  replaced *inside* the harness, never outsourced to another CLI.

## known route defects

Both were found the hard way; neither is a model defect, and both are harness-side.

| date | symptom | cause | fix |
|---|---|---|---|
| 2026-10-07 | `openai/gpt-6.1-sol` failed every call with **400 «Reasoning is mandatory for this endpoint and cannot be disabled»** and zero tokens | the route offered an `off` reasoning level the endpoint forbids, so a caller naming no effort landed on it | declare `off: null` — "this level does not exist" — not a value that means "disabled"; on pi 1.4.0 the catalog entry carries `off: null` and `--thinking off` is **clamped to `low`** |
| 2026-10-08 | every `openrouter/*` child route returned «subagent run failed» on a one-word probe | the OpenRouter key had expired, not the models | renew the key; keep the direct DeepSeek route alive as the fallback, which is why `base` names it first |

Rule that came out of it: a stalled delegation route is **absorbed inline or replaced by another
family**, never waited on — a worker that never returns costs more than a wrong answer.

## cache discipline (why swarms are cheap)

DeepSeek-family prompt caching keys on the prompt prefix. Build swarm workers as
**identical preamble + one bounded slice each**: the preamble is written once and cache-read by every
worker after the first. Keep the preamble byte-stable across workers and turns (same field order, no
timestamps, no per-worker wording drift) or the cache miss is yours to pay.

## price truth

Prices drift — don't duplicate them in patterns. The endpoint list
(`https://openrouter.ai/api/v1/models/<id>/endpoints`), the providers' own pricing pages, and the
local catalog snapshot own them; any number quoted in this file carries the date it was read. This
file owns *roles* and the two rules that survive a price change: **price is a triple**, and **an id
is not a price**.
