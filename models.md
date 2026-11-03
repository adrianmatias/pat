# model roles

Roles travel with the pattern collection; concrete ids are machine-local facts. Update the
right column per machine, keep the role names stable — patterns reference **roles only**.

## the roster (re-read 2026-11-03)

Nine models earn a place (ten rows — deepseek appears once per route, because its two routes are
priced differently). Each one earns it by being **first at something**, not by being good at
everything: a roster of near-equals is a roster that gets picked by vibe.

Prices are USD per million tokens, `in / out`, read on **2026-11-03** from the two sources that own
them: OpenRouter's `/api/v1/models/<id>/endpoints` (per-provider, per-quantization) and DeepSeek's own
pricing page. The local catalog (`~/.pi/agent/models-store.json`) is a convenience cache and records
the **floor** — the cheapest host of a model, usually an fp4 one — so a number taken from it is a lower
bound, not a cost. Read `## price is a triple` before quoting any of this.

| id | ctx | in / out (host actually routed) | what it is first at | role |
|---|---|---|---|---|
| `deepseek-official/deepseek-flash` | 1 M | peak 0.30 / 1.20 · off-peak 0.15 / 0.60 · cache-hit 0.003–0.006 | no third party in the path and no quantization lottery — the model as DeepSeek serves it | `base` / `main` on this machine |
| `openrouter/deepseek/deepseek-v4.1-flash` | 1.05 M | routed fp8 ≈ 0.103 / 0.60 (floor 0.035 / 0.50 = fp4 host) | cheap fresh input while the direct route is at peak or down | `base` (fallback, and the price reference when comparing) |
| `openrouter/qwen/qwen3.7-flash` | 1.0 M | 0.030 / 0.130, cache-read 0.006, one host (Alibaba) | cheapest **output** at 1 M ctx with no quantization spread and a first-party host | `base` when output-heavy · `hetero` |
| `openrouter/xiaomi/mimo-v2.6-pro` | 1.05 M | 0.387 / 0.783 fp8 (bf16 GMICloud 0.348 / 0.696 is the host to want) | best iq per dollar at 1 M context — the default `deep` | `deep` / `code` when dense |
| `openrouter/openai/gpt-6.1-sol` | 1.05 M | **1 / 5 first-party**; Azure and Bedrock charge 2 / 10 | strongest tool-loop per dollar | `agent` |
| `openrouter/openai/gpt-6.1-terra` | 1.05 M | **0.5 / 2.5 first-party**, cache-read 0.025 | frontier-lab judgement at a workhorse price | `deep` when iq/cost decides |
| `openrouter/moonshotai/kimi-k3.1-pro` | 1.05 M | 2 / 10 | always-thinking synthesis; the high-stakes adversarial read | `deep` (long synthesis) / `review` (high stakes) |
| `openrouter/z-ai/glm-5.3` | 1.05 M | 0.070 / 1.40 Wafer fp4 · 0.087 / 1.40 Morph fp8 · 0.080 / **3.60** InferenceNet fp4 | cheap input, strong adversarial findings, different lab from the base | `review` |
| `openrouter/z-ai/glm-5.3-flash` | 1.05 M | fp4 0.031 / 0.085 · fp8 0.042 / 0.268 | near-free verdicts; the cheap review pass and the tie-breaker | `judge` / `review` (cheap) / `hetero` |
| `openrouter/google/gemini-4-argon` | 1.05 M | 2 / 10 (1 / 5 on 2026-10-27) | the only non-OpenAI, non-Chinese-lab frontier model on this key | `duel` draft B / `review` (hetero) |

**Reserved, not on the roster:** `openrouter/minimax/minimax-m3.1-flash` — 1 M ctx, fp8 at
0.05 / 0.20 on Tenstorrent, a sixth lab. It enters `hetero` only when a swarm needs four or more
distinct labs; a cheaper member of an existing family is not diversity.

**Retired on 2026-11-03:** `mimo-v2.6-flash` as the "output-heavy workhorse" (`base` note). At
0.10 / 0.28 it was a hedge against a feared output price that does not exist — qwen3.7-flash is a third
of it on both axes. **2026-10-27:** `z-ai/glm-4.7` (202 k ctx, 0.40 / 1.75), which was still pinned as
the reviewer model in `~/.pi/agent/agents/reviewer-glm.md` while `glm-5.3-flash` gives 5× the context
for a tenth of the input price. Nothing in `pat` ever named it; the stale pick lived in a harness
config, which is exactly where stale picks hide.

**Not on the roster, with reasons:** `deepseek-v4-pro` (direct 1.32 / 3.96 — dominated by gpt-6.1-terra
at 0.5 / 2.5 and mimo-v2.6-pro at 0.39 / 0.78, and the base family already covers deepseek);
`kimi-k2.7-code` (0.6 / 3.0 at 262 k — a coding specialist priced like a generalist, in a slot that
wants diversity, not code); `qwen3.8-flash` (0.15 / 0.47 at 1 M — superseded by 3.7-flash at a fifth of
the price); `z-ai/glm-5.2` (cheapest input anywhere at 0.006, but 6.80 output: a trap for any loop that
writes); `gpt-6-astra` (10 / 50 — nothing it does that sol does not do for a fifth).

## price is a triple: (id, route, quantization)

A model id has no price. Three things decide what a call costs, and the local catalog collapses them
into one misleading number. Measured on 2026-11-03:

- **Route.** DeepSeek's own `deepseek-flash` is 0.30 / 1.20 at peak and 0.15 / 0.60 off-peak (peak
  is 01:00–04:00 and 06:00–10:00 UTC, Mon–Fri — i.e. 09:00–12:00 in Madrid). The same model on
  OpenRouter routes to fp8 hosts at ≈ 0.103 / 0.60. Neither number is the other's footnote.
- **Quantization.** OpenRouter's floor for `deepseek-v4.1-flash` is 0.033 / 0.475 on an **fp4** host;
  the request that actually ran went to an **fp8** host at 0.103 / 0.60. On `glm-5.3` three hosts price
  the same input within 20 % — 0.070 / 1.40 (fp4), 0.087 / 1.40 (fp8), 0.080 / **3.60** (fp4) — so the
  input price does not tell you what the answer will cost, and "cheapest host" is not a shortcut worth
  taking: two of those three give up precision for nothing.
- **Endpoint count.** A one-lab model (`qwen3.7-flash`: two endpoints, both Alibaba) has one honest
  price; a 40-endpoint model (`glm-5.3-flash`) has forty, and the cheapest is not the one you would pick.

So: before a big batch, read the endpoint list for the ids you are about to spray, and price the
**host** you will land on. Do not pin hosts to "fix" this — default routing already landed on fp8 for
deepseek and first-party for the OpenAI models on 2026-11-03, and a pin that filters to one host buys
nothing today while adding a failure mode for tomorrow.

Two more numbers that decide a swarm: `cache-read` on the direct route is 0.003 off-peak / 0.006 peak
against 0.005–0.008 through OpenRouter — inside the noise for a prefix-cached swarm, so route by
price and availability, not by cache. And a floor is not an average: quoting `deepseek-flash` at the
catalog's 0.035 understates the input side of a real turn by 3×, and 0.50 understates its output only
when the host happens to be a cheap one.

## role table

| role | job | never | pick today (this machine) |
|---|---|---|---|
| `base` / `main` | cheap agentic loop, swarm workhorse | — | **deepseek 4.1 flash**: `deepseek-official/deepseek-flash` (this harness's default) · `openrouter/deepseek/deepseek-v4.1-flash` when OpenRouter is up and DeepSeek is at peak · `qwen3.7-flash` when the loop writes more than it reads |
| `deep` | plans, architecture, long synthesis | auto-fallback to it | `openrouter/xiaomi/mimo-v2.6-pro` (default) · `openrouter/openai/gpt-6.1-terra` (iq/cost) · `openrouter/moonshotai/kimi-k3.1-pro` (1 M synthesis) |
| `agent` | hard agentic turns, tool-heavy | — | `openrouter/openai/gpt-6.1-sol` (first-party 1/5) · `mimo-v2.6-pro` · `kimi-k3.1-pro` |
| `code` | bounded implementation chunks | — | `base` (deepseek 4.1) first; `mimo-v2.6-pro` if dense |
| `review` | adversarial pass | **same model family as the author** | author=deepseek → `glm-5.3` / `glm-5.3-flash` (cheap pass) · `mimo-v2.6-pro` · `gemini-4-argon` (non-Chinese-lab check) · `kimi-k3.1-pro` (high stakes) |
| `judge` | cheap tie-breaker / scorer | the models being judged | `glm-5.3-flash`, else `base` |
| `hetero` | swarm diversity slot | repeating one family | rotate `glm-5.3-flash`, `qwen3.7-flash`, `gemini-4-argon`, and `minimax-m3.1-flash` for a fourth lab |

Generation note: the price spread that used to separate the frontier picks is gone — on 2026-11-03
`gpt-6.1-sol` (1/5), `kimi-k3.1-pro` (2/10) and `gemini-4-argon` (2/10) are within one step of each
other, so pick them by **what they are good at**, not by price. `gpt-6.1-terra` at 0.5 / 2.5 is the one
OpenAI-lab model that is priced like a workhorse; it takes the iq/cost sub-slot that `gpt-6.1-sol` used
to hold, and it earns `agent` only if it passes the same frozen tasks — until then `agent` stays on sol.
`gemini-4-argon` stays on the roster for **family diversity**: the cheap review picks (mimo, glm, kimi)
are three Chinese labs, which is diverse by vendor and not by training culture.

## known route defects

Both were found the hard way; neither is a model defect, and both are harness-side.

| date | symptom | cause | fix |
|---|---|---|---|
| 2026-10-07 | `openai/gpt-6.1-sol` fails every call with **400 «Reasoning is mandatory for this endpoint and cannot be disabled»** and zero tokens | the route offered an `off` reasoning level the endpoint forbids (a hand-declared `off: none`), so a caller naming no effort landed on it | declare `off: null` — "this level does not exist" — not a value that means "disabled". On pi 1.4.0 the catalog entry for `gpt-6.1-sol` carries `off: null` and `--thinking off` is **clamped to `low`**: verified 2026-11-03 with two live calls (off and medium), both answered |
| 2026-10-08 | every `openrouter/*` child route returns «subagent run failed» on a one-word probe | the OpenRouter key had expired, not the models | renew the key; keep one non-OpenRouter route (`deepseek-official`) alive as the fallback, which is why `base` names it first |

Rule that came out of it: a stalled delegation route is **absorbed inline or replaced by another
family**, never waited on — a worker that never returns costs more than a wrong answer.

## no subscription routes

Tokens come from API keys only: `deepseek-official` and `openrouter`. There is no Anthropic
subscription route, and no reason to build on one: `claude` is not an author family, not a reviewer,
and not a role pick. A model that requires a subscription is not a candidate here — if a role needs
one, the role is wrong, not the key. A harness profile may still list an `anthropic` provider;
removing its display name does not disable the route, so check what the harness actually dispatches.

Why deepseek 4.1 is `main`: speed, price, capability, and **prompt-cache friendliness** — it is the
default workhorse for loops and swarms. (A standing preference, not a requirement: the roles are the
contract, the ids are today's pick.)

## routing through the local tier

Where a local model router is mounted, single-agent turns can just use it — it tiers per turn
(plan/execute/utility) over the same providers. Patterns that pin roles (swarms, review pairs) stay
explicit: their economics depend on the exact mix.

## cache discipline (why swarms are cheap)

DeepSeek-family prompt caching keys on the prompt prefix. Build swarm workers as
**identical preamble + one bounded slice each**: the preamble is written once and cache-read by
every worker after the first. Keep the preamble byte-stable across workers and turns (same field
order, no timestamps, no per-worker wording drift) or the cache miss is yours to pay.

## price truth

Prices drift — don't duplicate them in patterns. The endpoint list
(`https://openrouter.ai/api/v1/models/<id>/endpoints`), the providers' own pricing pages, and the local
catalog snapshot (`~/.pi/agent/models-store.json`, refreshed by the harness, floors only) own them; any
number quoted in this file carries the date it was read. This file owns *roles* and the two rules that
survive a price change: **price is a triple**, and **an id is not a price**.
