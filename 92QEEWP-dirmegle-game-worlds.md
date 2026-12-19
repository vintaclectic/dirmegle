# DirMegle Game Worlds: a cinematic video-to-video play system

## Assumptions and north star

The current product already has a React/Vite frontend, a draggable `GameOverlay`, `useGames`, socket events, XP/Karma, and a game engine for short party games. This proposal keeps those contracts and adds a higher-order layer rather than replacing the core match experience.

**North-star metric:** completed “world sessions” per active match (a session means at least 8 minutes, one meaningful choice per player, and a shared ending).

**Target behavior:** after a match connects, players choose or accept a world, claim roles, make consequential choices, and finish a small story together instead of opening a one-question mini-game. Initial target: +25% match duration and +15% next-day return among players exposed to Worlds, measured against the existing game picker over a 14-day cohort.

The product promise is: **“Meet a stranger. Enter a world. Leave with a story.”** “Made in Blender” is interpreted as cinematic 3D-world energy, not a requirement to ship a heavy Blender runtime in the first release. Use authored 2.5D scene cards, layered motion, camera framing, sound cues, and optional WebGL/WebGPU set pieces; progressively enhance on capable devices.

## 1. UX strategy

### The journey

1. **Match lands — curiosity.** The match screen shows “Worlds are ready” beside the existing Games control; no forced modal.
2. **World preview — anticipation.** A 10-second animated scene card previews premise, roles, duration, intensity, and the first choice. Both players can inspect before opting in.
3. **Consent + roles — agency.** Each player selects “play,” “spectate,” or “not now,” then chooses a role from a small, balanced set. Sensitive themes are clearly tagged and never silently assigned.
4. **Cold open — delight.** The overlay briefly reframes video tiles as a cinematic tableau, introduces the setting, and gives each player a private objective plus a shared objective.
5. **Scenes — flow.** Every scene has one readable choice, one 20–60 second interaction beat, and one visible consequence. The host is a facilitator, not a single point of failure.
6. **Climax — ownership.** Players combine clues, performances, votes, or timed actions to resolve the conflict. A “director” cue changes camera treatment, lighting, and sound without obscuring faces.
7. **Ending + memory — warmth.** The group receives a title, a 10-second replay card, XP/Karma, and an optional “save this world seed / rematch this cast” action. Reporting, leave, and privacy controls remain immediately available.

### Friction budget and cognitive load

Intentional friction: previewing the premise, explicit opt-in, role consent, and a single safety check before intense themes. Removed friction: no account upgrade before preview, no long rules page, no host-only progression, and one-tap “skip scene” that preserves the other player’s dignity.

Reveal information in layers: premise → role → current scene → choice → consequence. Never show more than three active controls in the scene footer. Persistent rail: timer, scene number, safety menu, and “leave world.”

### Premium preview moments

Free users see the full premise, role cards, first scene, and a playable world ending. Premium/God visual treatment is previewed through a short, labeled “director’s cut” scene card, richer environments, and branching depth—not through a blurred unusable screen.

## 2. Visual direction

- **Palette:** `#070A12` void navy background; `#121A2B` surfaces; `#8B5CF6` Free accent (playful signal); `#22D3EE` Premium accent (clarity and depth); `#F5B942` God accent (rare mythic reward); `#F5F7FF` text; `#A8B2C7` secondary text; `#E05252` safety/error. Tier colors are never the only status cue.
- **Typography:** Inter or system sans for controls; `Space Grotesk` for world titles; 14px body, 16px default interactive text, 20px scene prompt, 32px world title, 44px climax title. Use 600 for labels, 700 only for the current objective.
- **Spacing:** 4px base; scale 4/8/12/16/24/32/48. Cards use 16px radius; world preview uses 24px radius.
- **Motion:** 180ms controls, 320ms panel transitions, 700ms scene reveal. Use opacity/translate/scale before blur. Ambient particles and camera drift are capped to respect reduced motion; no loop competes with faces or subtitles.

## 3. Free, Premium, and God

| Tier | Visible and usable | Earned upgrade value |
|---|---|---|
| Free | 3 rotating worlds/week, 2-player and 3-player casts, one branch per scene, basic scene motion, full safety controls, spectator mode | The core social experience is complete; limits are variety and production depth |
| Premium | Unlimited standard worlds, 4–6 player casts, 3–5 branches, custom role preference, expanded sound/scene packs, saved world seeds | More control, replayability, and group scale—not better access to people |
| God | Monthly “mythic” world drops, director mode, 6–8 player casts, dynamic scene transitions, creator remix tools, private premiere rooms, collectible endings | Prestige, authorship, and spectacle; never a pay-to-win social advantage |

Locked content uses a visible card with title, preview still, tier badge, and “See what this adds” disclosure. Do not blur faces or hide the premise. If a Free player reaches a gated branch, the story resolves with a satisfying public ending and a single optional upgrade card.

## 4. World formats (the sophistication layer)

Ship four templates first, each with a deterministic seed and authored fallback:

1. **The Last Broadcast** — players are rival hosts rebuilding a broken signal; clues arrive as visual overlays and each choice changes who trusts whom.
2. **Heist at the Moon Hotel** — roles have asymmetric information; players negotiate, improvise cover stories, and decide who gets the artifact.
3. **The Tiny Kingdom** — a funny political drama with alliances, public votes, and private objectives; ends in a shared coronation or peaceful split.
4. **Dream Cartographers** — players describe, draw, or mime landmarks while the system turns them into a shared illustrated map; choices determine the ending landscape.

Every world is authored as a scene graph: `world → scene[] → beat[] → choice[] → consequence[] → ending`. Server authority owns the graph state and validates actions; client presentation owns animation, camera framing, captions, and fallback rendering. AI may suggest prompts or summarize a scene, but never silently changes rules, exposes a private objective, or evaluates a person.

## 5. Component plan

- `WorldsLauncher`: closed, preview, loading, unavailable; reusable from Lobby and Match.
- `WorldPreviewCard`: free/premium/God variants; hover/focus/selected/locked; includes duration, cast size, content tags, and “Preview.”
- `RoleDraft`: open, selecting, confirmed, conflict; supports keyboard and 44px targets.
- `SceneStage`: 2D fallback, enhanced motion, WebGL enhancement; loading, active, reduced-motion, disconnected.
- `ChoiceDeck`: 2–3 choices; available, selected, submitted, revealed, timed-out.
- `PrivateObjectiveCard`: collapsed/visible/expired; never included in public event payloads.
- `DirectorCue`: ambient/scene-change/climax; honors reduced motion and audio mute.
- `SafetyRail`: report, mute, leave, theme opt-out, and “skip this scene.”
- `WorldRecap`: ending title, cast contribution, XP/Karma, replay/save/share controls.
- `EntitlementPreview`: Free/Premium/God comparison with honest fallback copy.

Extend `GameOverlay` with a `world` mode rather than duplicating the match shell. Extend the existing game hook with a typed `WorldState` and events (`world:preview`, `world:join`, `world:action`, `world:scene`, `world:end`, `world:leave`).

## 6. Screen layout and interaction

```text
┌─────────────────────────────────────────────────────────────┐
│ [world title]  Scene 2/6   [timer]        [⋯ safety] [Leave]│
├──────────────────────┬──────────────────────────────────────┤
│  VIDEO GRID           │  SCENE STAGE                        │
│  local + remote       │  art / motion / captions            │
│  role badges          │  current objective                  │
│                      ├──────────────────────────────────────┤
│                      │  [ Choice A ] [ Choice B ] [ Choice C]│
├──────────────────────┴──────────────────────────────────────┤
│ private objective • connection state • [skip scene] [chat]  │
└─────────────────────────────────────────────────────────────┘
```

At ≥1024px, keep video and stage side-by-side; at 640–1023px, stack video as a 40vh strip above the stage; below 640px, show one primary video tile, a horizontal participant rail, and a full-width stage. The scene header and safety rail stay sticky. All controls are at least 44×44px, focus-visible, labeled for screen readers, and usable without drag. Swipe can move between recap cards, never between irreversible choices. Respect `prefers-reduced-motion`, captions, keyboard navigation, and WCAG 2.1 AA contrast.

## 7. Monetization hooks

Trigger prompts only after demonstrated value:

- after a Free player completes scene one: “That was chapter one. Premium opens the next branch.”
- when a group votes to replay a completed world: “Keep this cast together with unlimited worlds.”
- when God director mode is previewed in a recap: “Direct the next premiere.”

Recommended modal copy:

> **Your story has another door.** Premium adds deeper branches, bigger casts, and unlimited standard worlds. You can finish this world for free.  
> **Primary:** Explore Premium  **Secondary:** Keep playing free

No fake countdowns or scarcity. Truthful urgency is limited to clearly dated monthly God drops. Declining returns players to the scene with no hidden cooldown, score loss, or social punishment.

## 8. Exactly three A/B experiments

1. **Worlds entry point.** Hypothesis: a contextual “Worlds are ready” card creates more starts than a generic Gamepad button. A: existing button; B: card with animated preview. Primary: world starts per connected match. Estimate: 4,000 connected matches total (2,000/variant) for 80% power at a roughly 10% relative lift.
2. **Preview depth.** Hypothesis: showing the first consequence before opt-in increases completion without increasing early exits. A: premise only; B: premise + 10-second playable preview. Primary: completed world sessions / starts. Estimate: 6,000 starts total (3,000/variant).
3. **Upgrade timing.** Hypothesis: a prompt after scene one outperforms a prompt at world selection while preserving free completion. A: selection prompt; B: post-scene-one prompt. Primary: paid conversion per exposed user; guardrail: report rate and Free session completion. Estimate: 10,000 exposed users total (5,000/variant).

## 9. Self-critique

- Profit Optimization: **21/25** — upgrade moments are contextual and tier value is clear, but price/packaging still needs real cohort data.
- User Delight: **24/25** — the system creates shared memories and expressive play without removing the free core.
- Technical Feasibility: **20/25** — it extends existing socket/game surfaces, but scene authoring and server validation are a meaningful new subsystem.
- Brand Alignment: **23/25** — playful, cinematic, social, and restrained; the mythic God layer is intentionally rare.

**Total: 88/100.** Weakest area is technical feasibility. Revision that raises it above 93: launch Worlds v1 as server-authored JSON scene graphs rendered by the existing React overlay and CSS/Canvas motion, with a 2D fallback on every scene; defer WebGL/WebGPU and Blender asset ingestion until telemetry proves a scene template earns repeat play. This keeps the “made in Blender” ambition as an enhancement path while making the first release testable, accessible, and cheap to iterate.

## Suggested build sequence

1. Add typed scene-graph contracts and server-authoritative world events beside existing `GameType` events.
2. Build `WorldPreviewCard`, `RoleDraft`, and `SceneStage` inside the existing draggable `GameOverlay`.
3. Ship one Free world and one Premium preview with full safety/leave behavior.
4. Instrument starts, scene completion, opt-outs, skips, endings, replay, and upgrades.
5. Add the remaining templates and God director mode only after the first experiment has a stable completion signal.

**Decision record:** choose a staged scene-graph Worlds system over a first-release full 3D runtime because it preserves the requested cinematic ambition while fitting the current React/socket architecture, accessibility requirements, and reversible iteration loop. Undo by reverting this proposal or replacing `SceneStage` with a WebGL renderer after measurement.
