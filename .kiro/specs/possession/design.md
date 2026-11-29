# Design Document: Possession

## Overview

Possession is a solo party game played on two devices: a Possessed_Device (laptop) running a new `possession` screen, and a Player_Phone running the existing Listen/Speak/Reveal screens unchanged. The Possessed_Device screeches riddles as `text` Packets; the phone hears them on Listen, the player answers on Speak, and the laptop judges the reply with a pure Answer_Matcher. Three correct answers break three Seals and reveal a Demon_Name in three Fragments; a final "SPEAK MY NAME" round ends the game as EXORCISED or, if the Possession_Meter fills first, as POSSESSED.

The feature adds no Core Packet type, no server use and no new protocol. It is built almost entirely from pieces that already exist:

- `encode()`, `decode()`, `SIZE_CAP` and the `text` Payload from `@screech/core` (`packages/core/src/codec.ts`, `index.ts`).
- The audio session, transmit path, mic capture, haunt-player and `qrcode`/`layoutQr` QR drawing from `apps/web` (`spirit-box-app`, `haunting-sounds`).
- The Flow_Reducer (`apps/web/src/logic/flow.ts`) and the screen-switch pattern in `App.tsx`, which already hosts `hunt-setup` and `seance-host` as sibling screens reached from Awaken/Speak and returning to whichever screen opened them.
- The 5-second dedupe (`apps/web/src/logic/dedupe.ts`), the Quiet_State/sound-gate rules (`apps/web/src/logic/haunt-rules.ts`), and the fixed `SOUND_SPECS` table (`apps/web/src/logic/haunt-synth.ts`).

New code is almost entirely pure logic in `apps/web/src/logic/possession-*.ts`, plus two new screens, one new hook, and small, targeted additions to `flow.ts`, `haunt-rules.ts` and `Reveal.tsx`.

### Research findings that shape the design

1. **The screen-switch pattern for a self-contained sub-mode is already established twice** (`hunt-setup`, `seance-host`): the mode gets one `Screen` value, opens from a control on Awaken/Speak guarded by "neither listening nor transmitting," remembers the screen it came from (`huntReturn`), and owns all of its own state outside `FlowState` via a dedicated hook (`useBeacon`, `useSeanceHost`). Possession follows this exactly: a `'possession'` screen value, a `usePossession` hook owning the Start/Table/End state machine, and `huntReturn`-style "came from" tracking reused as-is (same field, since Possession is mutually exclusive with Ghost Hunt and Séance by the same guard).

2. **`useBeacon.ts` is the closest existing analogue to the Possession screech loop**: it already does "unlock audio inside the tap → open mic/engine → `playWaveform` → wait → repeat on an interval, with a countdown and a quiet/no-progress message," using an injectable `BeaconDeps` object for testability (clock, random, `playWaveform`, `loadEngine`, `ensureRunning`). Possession's screech/listen/repeat loop reuses this shape (own `PossessionDeps`), but it must *also* run mic capture concurrently (Beacon never listens), so the hook additionally owns an `AudioSessionApi`-style capture lifecycle copied from `useAudioSession`'s mic-open/capture-start sequence, not a new one.

3. **`Listen.tsx`'s packet-routing chain (`checkinRoute` → `huntRoute` → `screenState`) is the template for how the Possessed_Device must classify a decoded packet during a game**: Possession needs its own small pure router, `possessionRoute`, that takes a `decode()` `Result` and classifies it as `answer` (a `text` Packet), `wrong-type` (any other payload type, for the "The demon only hears words." note) or `ignore` (decode failure, multipart, or a byte-identical echo of the Possessed_Device's own last screech). This mirrors `screenState`'s totality and never-throws style.

4. **`dedupe.ts`'s `dedupeStep` is reused unchanged** for Requirement 10.10 (5-second repeat-decode window), keyed by the decoded packet's hex bytes, exactly as `Listen.tsx` already keys hunt-clue dedupe by `hex(bytes)`.

5. **The Quiet_State exception (assumption 18 / Requirement 14) is a pure addition to `haunt-rules.ts`, not a fork of it.** `quietState()` already takes a `QuietInputs` record with an optional flag (`beaconActive`) that forces quiet to `true` even while other inputs would say otherwise; Possession adds a symmetric optional flag, `decodePaused`, that forces quiet to `false` even while `captureActive` is `true` (the asymmetric case no existing flag covers: open mic, but not quiet, during the pause). This is a one-line change to an `||`/boolean function plus one more optional field, fully backward compatible with every existing call site (`useHaunt.ts`'s bridge, which does not pass `decodePaused` and is therefore untouched).

6. **`haunt-player.ts`'s `play()` already returns a `PlayResult` with a `started`/`reason` shape and length-capped sounds (`SOUND_SPECS`, all ≤ 2.0 s) good for "reaction sound ends or 2 s, whichever is first" (Requirement 14.2)**: no new audio primitive is needed; the Decode_Pause is a plain `setTimeout`-driven boolean in the Possession hook, cleared early by the existing `finished`-style completion the player does not expose per-call today — so the hook times the pause itself (`Math.min(soundDurationEstimate, 2000)` is not reliable without the player exposing duration; instead the hook pins the pause to exactly 2000 ms, which is always ≥ every `SOUND_SPECS` duration used (`sealed-thud` ≤ 1.5 s, `broken-crackle` ≤ 1.2 s, `whisper` ≤ 2.0 s) and therefore satisfies "ends when the sound ends or after 2 s, whichever comes first" by construction, since the sound itself never outlasts 2 s).

7. **`SetupQr`/`layoutQr` already do everything Requirement 2.4–2.6 need** (inline SVG QR, "could not be drawn" fallback to link text, responsive sizing). The Start_Screen reuses `SetupQr` directly with the Site_Address as `link`, following the exact pattern `HuntSetup.tsx`'s `pageBaseUrl()` already uses for `origin + pathname` with no query/fragment.

8. **`localStorage` wrapper pattern**: `seance-storage.ts`'s `StorageLike` interface plus pure parse/serialize functions that default on any throw is the direct template for `possession-storage.ts` (Requirement 16). No new pattern is introduced.

9. **Architecture scan precedent**: `apps/web/tests/architecture.test.ts` already walks every file under `src/logic` and fails if it imports React, imports forbidden packages, or mentions a browser audio API by name. The same test (extended with the storage/clock globals `localStorage`, `Date.now`, `Math.random`, `performance.now` as additional forbidden bare references inside `possession-*.ts` pure modules, matching how the pure reducer/matcher/picker modules must take these as parameters) is reused to enforce Requirements 5.11 and 9.1 — no new test harness is needed, only new assertions in the existing scan.

### Ars Goetia numbers (Appendix B) — verification against a second source

Appendix B's ranking follows the 1904 Mathers/Crowley edition of the *Lesser Key of Solomon*, the edition named in Open Point 7. I checked every one of the 24 numbers in Appendix B against a second, independent source — [esotericwitch.com's "The 72 Spirits of the Ars Goetia"](https://esotericwitch.com/goetia/spirits/), a reference table explicitly built "in the order of the 1904 Mathers and Crowley edition" — and separately spot-checked rank/legion text on [Wikipedia's "List of demons in the Ars Goetia"](https://en.wikipedia.org/wiki/List_of_demons_in_the_Ars_Goetia). All 24 numbers match exactly, including the one commonly-confused spelling pair in the bank: the design's "Caim" is numbered 53, which the second source lists under its more recent-scholarship spelling "Camio" (also "Caim," "Caym") at the same position, 53rd — the number is unaffected by the spelling choice kept in Requirement 7.

| Name in Possession | Appendix B number | Second-source number | Match |
| --- | --- | --- | --- |
| Bael | 1 | 1 | yes |
| Amon | 7 | 7 | yes |
| Buer | 10 | 10 | yes |
| Ipos | 22 | 22 | yes |
| Bune | 26 | 26 | yes |
| Gaap | 33 | 33 | yes |
| Raum | 40 | 40 | yes |
| Caim | 53 | 53 (as Camio/Caim/Caym) | yes |
| Marbas | 5 | 5 | yes |
| Botis | 17 | 17 | yes |
| Furfur | 34 | 34 | yes |
| Stolas | 36 | 36 | yes |
| Vepar | 42 | 42 | yes |
| Zagan | 61 | 61 | yes |
| Orias | 59 | 59 | yes |
| Murmur | 54 | 54 | yes |
| Andromalius | 72 | 72 | yes |
| Andrealphus | 65 | 65 | yes |
| Decarabia | 69 | 69 | yes |
| Dantalion | 71 | 71 | yes |
| Marchosias | 35 | 35 | yes |
| Naberius | 24 | 24 | yes |
| Amdusias | 67 | 67 | yes |
| Forneus | 30 | 30 | yes |

**Result: Appendix B is confirmed correct against a second source. No changes are needed.** Open Point 7 is resolved: no second source contradicts the brief's numbers.

On Open Point 1 (Forneus has 7 letters, not 8+): the second source's own biography confirms Forneus governs 29 legions and teaches rhetoric, independent of name length — the length issue is purely about the Nightmare tier's "8 or more letters" description, not about Forneus's identity or number. The design keeps the brief's default from Requirement 7.1 and assumption/Open Point 1: the Nightmare list is unchanged, and the rule is stated as "7 or more letters" (see Data Models).

## Architecture

```mermaid
flowchart LR
  subgraph core["@screech/core (pure, unchanged)"]
    ENC["encode / decode / SIZE_CAP<br/>text Payload"]
  end
  subgraph logic["apps/web/src/logic (pure, new)"]
    BANK["possession-bank.ts<br/>RIDDLE_BANK constant"]
    MATCH["possession-match.ts<br/>answerMatches"]
    PICK["possession-pick.ts<br/>pickRiddles / pickReplacement"]
    NAMES["possession-names.ts<br/>NAME_LISTS, GOETIA_NUMBERS, pickDemonName"]
    SPLIT["possession-split.ts<br/>splitName"]
    HINTS["possession-hints.ts<br/>firstLetterHint / patternHint"]
    GAME["possession-game.ts<br/>possessionReducer"]
    ROUTE["possession-route.ts<br/>possessionRoute"]
    STORAGE["possession-storage.ts<br/>parse/serialize Stored_Values"]
    LEVELS["possession-levels.ts<br/>LEVEL_SETTINGS table"]
    RULES["haunt-rules.ts (extended)<br/>quietState decodePaused flag"]
    FLOW["flow.ts (extended)<br/>possession screen + events"]
  end
  subgraph audio["apps/web/src/audio (unchanged)"]
    SESSION["session.ts / transmit.ts / mic.ts / capture.ts"]
    PLAYER["haunt-player.ts"]
  end
  subgraph ui["apps/web/src/ui (new + 1 extended)"]
    USEPOSS["usePossession.ts<br/>owns game state, screech/listen loop,<br/>Decode_Pause, storage writes"]
    START["screens/possession/PossessionStart.tsx"]
    TABLE["screens/possession/PossessionTable.tsx"]
    END["screens/possession/PossessionEnd.tsx"]
    REVEAL["Reveal.tsx (extended)<br/>Reply_Control"]
    QR["SetupQr.tsx (reused, unchanged)"]
  end
  ENC --> GAME
  ENC --> USEPOSS
  BANK --> PICK
  BANK --> MATCH
  BANK --> HINTS
  NAMES --> GAME
  SPLIT --> GAME
  LEVELS --> GAME
  LEVELS --> PICK
  PICK --> GAME
  MATCH --> GAME
  HINTS --> GAME
  GAME --> USEPOSS
  ROUTE --> USEPOSS
  STORAGE --> USEPOSS
  RULES --> USEPOSS
  SESSION --> USEPOSS
  PLAYER --> USEPOSS
  USEPOSS --> START & TABLE & END
  FLOW --> START
  QR --> START
```

### Screen flow

```mermaid
stateDiagram-v2
  [*] --> Awaken
  Awaken --> PossessionStart: Possession_Control
  Speak --> PossessionStart: Possession_Control
  PossessionStart --> Awaken: leave (not started)
  PossessionStart --> Speak: leave (not started)
  PossessionStart --> PossessionTable: Start_Tap succeeds
  PossessionTable --> PossessionEnd: game ends (won or lost)
  PossessionTable --> Awaken: leave mid-game
  PossessionTable --> Speak: leave mid-game
  PossessionEnd --> PossessionStart: Play again (same Level)
  PossessionEnd --> Awaken: leave
  PossessionEnd --> Speak: leave
```

`Possession_Mode` is one `Screen` value, `'possession'`, exactly like `'hunt-setup'` and `'seance-host'`. `App.tsx` renders a single `Possession` container component that owns a local `phase: 'start' | 'table' | 'end'` (driven by `usePossession`) and switches between `PossessionStart`, `PossessionTable` and `PossessionEnd` internally — the Flow_Reducer does not need a phase per se, only the entry/exit transitions, matching how `SeanceHost` internally manages `SeancePhase` (`'form' | 'starting' | 'open' | 'ended'`) without exposing it to `FlowState`.

### Why Possession state stays out of `FlowState`

`FlowState` enforces the Speak/Listen mutual exclusion for the normal screens. Possession's own concurrent screech+listen loop is a different invariant entirely (the Possessed_Device transmits and listens in the same loop, which `FlowState`'s `canTransmit`/`canListen` guards explicitly forbid for the normal screens). Folding Possession into `FlowState` would force every other transition to reason about a loop it cannot affect. Instead, `flow.screen` gains one value and one "came from" field reused from the existing `huntReturn` field (renamed in the type as `modeReturn` would ripple needlessly; the design keeps `huntReturn` as the single "which of Awaken/Speak opened the current sub-mode" field and reuses it for Possession too, since Ghost Hunt, Séance and Possession are mutually exclusive by the same `!transmitting && !listening` guard and never need independent "return to" values at once).

## Components and Interfaces

### `apps/web/src/logic/possession-levels.ts`

```ts
export type Level = 'novice' | 'adept' | 'nightmare';
export type Tier = 'easy' | 'medium' | 'hard';

export interface HintRule {
  readonly afterWrongAnswers: number; // 1 or 2
  readonly kind: 'first-letter' | 'pattern';
}

export interface LevelSettings {
  readonly tierPattern: readonly [Tier, Tier, Tier];
  readonly screechLimit: number;
  readonly hintPlan: readonly HintRule[];
  readonly strikeLimit: number;
  readonly nameMinLetters: number;
  readonly nameMaxLetters: number | null;
  readonly fragmentDisplay: 'positioned' | 'reveal-order';
}

export const LEVEL_SETTINGS: Readonly<Record<Level, LevelSettings>>;
```

Built exactly from the Requirement 3 table. `nameMinLetters`/`nameMaxLetters` bound which Name_List a Level draws from — informational here only, since each Level already has its own fixed `NAME_LISTS[level]` (Components below); the bounds exist so a unit test can assert every name in each list falls in its Level's stated range (4 letters for Novice; 5–6 for Adept; 7+ for Nightmare, honoring the Open Point 1 default of "7 or more letters").

### `apps/web/src/logic/possession-bank.ts`

```ts
export type Category =
  | 'death' | 'creatures' | 'body' | 'night' | 'sound' | 'time' | 'objects' | 'nature';

export interface Riddle {
  readonly id: string;           // "E1".."E25", "M1".."M20", "H1".."H15"
  readonly tier: Tier;
  readonly category: Category;
  readonly primaryAnswer: string;     // as written in Appendix A, lowercase
  readonly alternatives: readonly string[];
  readonly text: string;              // Riddle_Text, ASCII
}

export const RIDDLE_BANK: readonly Riddle[]; // exactly the 60 entries of Appendix A, in order
export function riddlesByTier(tier: Tier): readonly Riddle[];
export function riddleById(id: string): Riddle | null;
```

A literal TypeScript array transcribed verbatim from Appendix A (tier derived from the `E`/`M`/`H` prefix, matching Requirement 4.1–4.2). No parsing step: the brief's `ID | Category | Primary (also: Alts) | Text` format is the source the author transcribes from once; there is no runtime parser for it, so there is nothing to round-trip beyond the transcription itself, which the integrity tests check directly against literal expected values (ASCII, counts, uniqueness).

### `apps/web/src/logic/possession-match.ts`

```ts
export interface MatchCandidate {
  readonly normalised: string;  // Normalised_Form of this candidate
  readonly sourceLetters: number; // letters of the un-suffixed source word (for the typo-length gate)
}

export function normalise(reply: string): string; // assumption 1
export function candidatesForRiddle(riddle: Riddle): readonly MatchCandidate[]; // assumption 2
export function candidatesForName(name: string): readonly MatchCandidate[]; // 5.10: name, no alternatives, no plurals
export function levenshteinAtMost1(a: string, b: string): boolean; // true iff edit distance 0 or 1

export type MatchResult = 'exact' | 'typo' | 'none';
export function answerMatches(reply: string, candidates: readonly MatchCandidate[]): MatchResult;
```

`answerMatches` first normalises `reply`; if `reply`'s normalised form is empty, it returns `'none'` at once (Requirement 5.4) without running any edit-distance check. Otherwise it checks exact membership (`'exact'`), then — only for candidates with `sourceLetters >= 5` — a single-edit match (`'typo'`), then `'none'`. `levenshteinAtMost1` is a short-circuiting edit-distance check (length difference > 1 rejects immediately; otherwise a single pass, since distance-1 never needs full dynamic programming). The Possession_Game treats both `'exact'` and `'typo'` as a correct answer; the distinction exists only so a future UI could show "(typo allowed)" and so the property tests can assert the typo boundary precisely.

### `apps/web/src/logic/possession-pick.ts`

```ts
export type SeenLists = Readonly<Record<Tier, readonly string[]>>; // riddle IDs seen on this device

export interface PickedGame {
  readonly riddles: readonly [Riddle, Riddle, Riddle]; // in Tier_Pattern order
  readonly seenLists: SeenLists; // possibly reset per Tier (6.4), to be stored
}

export function pickRiddles(level: Level, seenLists: SeenLists, random: () => number): PickedGame;

export interface ReplacementPick {
  readonly riddle: Riddle;
  readonly seenLists: SeenLists;
}

export function pickReplacement(
  tier: Tier,
  excludeIds: readonly string[],      // every riddle already shown this game
  excludeCategories: readonly Category[],
  seenLists: SeenLists,
  random: () => number,
): ReplacementPick;
```

Both functions take `random: () => number` (assumption 22) and are deterministic given the same arguments (Requirement 6.10). Internally, each draws from "unseen riddles of the Tier, in a Category not in `excludeCategories`"; if that set is empty, the Tier's Seen_List resets to `[]` before drawing from "any riddle of the Tier not in `excludeIds`, in an unused Category" (Requirement 6.3/6.4/6.8, assumption 11). `pickRiddles` calls the same core selection three times, each time excluding the Categories (not yet the IDs, since nothing is seen yet at game start) chosen so far, and seeds the Seen_Lists update as it goes so a mid-pick reset for one Tier doesn't get lost. `pickReplacement` reuses the identical core selection logic (extracted as an unexported `pickOne` with explicit `excludeIds`/`excludeCategories` parameters) rather than duplicating it, so `pickRiddles` is literally `pickOne` called three times — this is also why Requirement 6.7's invariant and 6.6's replacement rule are naturally one property, as found in the Property Reflection below.

### `apps/web/src/logic/possession-names.ts`

```ts
export const NAME_LISTS: Readonly<Record<Level, readonly string[]>>; // the three 8-name lists, Requirement 7.1
export const GOETIA_NUMBERS: Readonly<Record<string, number>>; // name -> Appendix B number

export function pickDemonName(level: Level, excludeName: string | null, random: () => number): string;
```

`pickDemonName` draws uniformly from `NAME_LISTS[level]` excluding `excludeName` (Requirement 7.2); since every list has 8 distinct names, excluding one always leaves 7 choices.

### `apps/web/src/logic/possession-split.ts`

```ts
export interface NameSplit {
  readonly fragments: readonly [string, string, string]; // longest-first order (assumption 8)
}

export function splitName(name: string): NameSplit; // MARBAS -> [MA, RB, AS]; BAEL -> [BA, E, L]
```

Pure arithmetic per assumption 8: `base = floor(n / 3)`, the first `n mod 3` fragments get one extra letter, consecutive slicing (no reordering of the letters themselves — "longer fragments first" falls out of assigning the extra letter to the first fragments in sequence, which is exactly what BAEL → BA, E, L demonstrates: lengths 2,1,1, already longest-first and consecutive).

### `apps/web/src/logic/possession-hints.ts`

```ts
export function firstLetterHint(primaryAnswer: string): string;              // "C"
export function patternHint(primaryAnswer: string): string;                  // "C _ _ _ _ E"
```

Pure string functions per Requirement 8.1–8.2, operating on the raw (unnormalised, as-written) Primary_Answer so the capitalisation and token count match the Appendix A text exactly (`candle` → `C`, `C _ _ _ _ E`).

### `apps/web/src/logic/possession-route.ts`

```ts
export type PossessionDecode =
  | { readonly kind: 'answer'; readonly text: string }
  | { readonly kind: 'wrong-type' }
  | { readonly kind: 'ignore' };

export function possessionRoute(
  result: Result<DecodedPacket>,
  lastSentBytes: readonly Uint8Array[], // the riddle/name Packets most recently screeched, for the self-echo check (10.5)
  decodedBytes: Uint8Array,
): PossessionDecode;
```

Mirrors `screenState`'s structure and never-throw guarantee (Requirement 10.9): a non-multipart `text` decode is `'answer'`; a non-multipart decode of any other type is `'wrong-type'` (Requirement 10.8); a decode failure, a multipart result, or `decodedBytes` byte-equal to any of `lastSentBytes` is `'ignore'` (Requirement 10.5, 10.9). The Echo_Guard and Decode_Pause windows (Requirement 10.4, 10.6) are time-based gates applied by `usePossession` *before* calling `possessionRoute` at all (so a Packet arriving during either window is dropped without even reaching the router), keeping `possessionRoute` itself a pure classifier with no clock.

### `apps/web/src/logic/possession-game.ts`

```ts
export interface RoundState {
  readonly riddle: Riddle;
  readonly wrongAnswers: 0 | 1 | 2;
  readonly hint: string | null;
  readonly screechCount: number;
  readonly shownRiddleIds: readonly string[];   // every riddle shown so far this game (6.2/6.6 bookkeeping)
  readonly shownCategories: readonly Category[];
}

export interface NamePhaseState {
  readonly demonName: string;
  readonly fragments: readonly [string, string, string];
  readonly fragmentOrder: readonly [0, 1, 2]; // a permutation (assumption 7)
}

export type PossessionPhase =
  | { readonly kind: 'round'; readonly round: RoundState }
  | { readonly kind: 'name'; readonly name: NamePhaseState; readonly round: RoundState };

export interface PossessionGameState {
  readonly level: Level;
  readonly phase: PossessionPhase;
  readonly seals: 0 | 1 | 2 | 3;
  readonly revealedFragments: readonly (0 | 1 | 2)[]; // positions revealed, in reveal order
  readonly strikes: number;
  readonly penaltiesMs: number;
  readonly startedAtMs: number;
  readonly endedAtMs: number | null;
  readonly outcome: 'running' | 'won' | 'lost';
  readonly seenLists: SeenLists; // carried so the host can persist it on every change
}

export type PossessionEvent =
  | { readonly type: 'start'; readonly level: Level; readonly nowMs: number; readonly random: () => number; readonly seenLists: SeenLists; readonly demonName: string }
  | { readonly type: 'screechStarted'; readonly nowMs: number }
  | { readonly type: 'screechEnded'; readonly nowMs: number }
  | { readonly type: 'answer'; readonly nowMs: number; readonly correct: boolean }
  | { readonly type: 'nameAnswer'; readonly nowMs: number; readonly correct: boolean }
  | { readonly type: 'finalWaitElapsed'; readonly nowMs: number }
  | { readonly type: 'replacementChosen'; readonly nowMs: number; readonly riddle: Riddle; readonly seenLists: SeenLists };

export function possessionReducer(
  state: PossessionGameState,
  event: PossessionEvent,
  settings: LevelSettings,
): PossessionGameState;
```

A pure reducer in the shape of `beaconStep`/`flowReducer`: every event already carries `nowMs` (Requirement 9.1), and the caller (`usePossession`) is responsible for calling `pickReplacement`/`pickDemonName`/`answerMatches` and feeding the *result* back in as an event (`'answer'` carries the already-computed `correct: boolean`, `'replacementChosen'` carries the already-picked `Riddle`), so the reducer itself never calls `Math.random()`, `performance.now()`, the Answer_Matcher or the Riddle_Picker directly — it only sequences state transitions from facts it is handed. This keeps `possessionReducer` itself trivially pure and keeps the "who calls the random/matching functions" responsibility in one place (the hook), matching how `beacon-machine.ts`'s `beaconStep` receives `random: deps.random()` already evaluated by the caller rather than calling it itself.

Transition summary (Requirement 9.5–9.16):
- `'start'` seeds `phase.round` from the first of three pre-picked riddles (the hook calls `pickRiddles` before dispatching `'start'`, mirroring `'replacementChosen'`), seals 0, strikes 0, draws `fragmentOrder` from `random` (Requirement 7.5).
- `'answer'` with `correct: true` on the round phase: breaks a Seal, reveals the next fragment position per `fragmentOrder`, and either moves to the next Round (hook supplies the next pre-picked riddle via a `'start'`-shaped continuation, or more precisely the hook pre-picks all three riddles at `'start'` time and the reducer just advances an index — see Data Models) or, on the third Seal, transitions `phase` to `'name'`.
- `'answer'` with `correct: false`: increments `wrongAnswers`; at 1 or 2 selects the hint from `settings.hintPlan`; at 3, is a loss (adds a Strike and `penaltiesMs += 30000`, and — unless Strikes now equal `strikeLimit` — expects a `'replacementChosen'` event next, dispatched by the hook once it has called `pickReplacement`).
- `'finalWaitElapsed'` on the round phase with no accepted answer is equivalent to the third wrong answer for scoring purposes (a Lost_Round), per Requirement 9.8/assumption 12.
- `'nameAnswer'` with `correct: true`: `outcome = 'won'`, `endedAtMs = nowMs`. With `correct: false`: Strike only, no penalty (Requirement 9.11).
- Whenever `strikes === settings.strikeLimit` after any of the above, `outcome` becomes `'lost'` and `endedAtMs = nowMs` immediately, overriding whatever else that event would otherwise have done next (Requirement 9.12), in any phase.
- Once `outcome !== 'running'`, `possessionReducer` returns `state` unchanged for every event (Requirement 9.15/9.18).
- `gameTimeMs(state)` (a small pure helper alongside the reducer) returns `(state.endedAtMs ?? nowMs) - state.startedAtMs + state.penaltiesMs` (Requirement 9.16).

### `apps/web/src/logic/haunt-rules.ts` (extended)

```ts
export interface QuietInputs {
  readonly screen: Screen;
  readonly captureActive: boolean;
  readonly playbackRunning: boolean;
  readonly beaconActive?: boolean;
  readonly decodePaused?: boolean; // NEW: forces quiet=false during a Possession Decode_Pause
}

export function quietState(i: QuietInputs): boolean {
  if (i.decodePaused) return false;
  return (
    i.screen === 'listen' ||
    i.screen === 'screeching' ||
    i.captureActive ||
    i.playbackRunning ||
    (i.beaconActive ?? false)
  );
}
```

This is the only change to an existing pure module. Every existing call site omits `decodePaused`, so `i.decodePaused` is `undefined` (falsy) and behavior is bit-for-bit unchanged for Ghost Hunt, Séance and the normal screens; `useHauntBridge` is not touched. `usePossession` calls `hauntPlayer.update({ quiet: quietState({ screen: 'possession', captureActive: true, playbackRunning, decodePaused }), soundOn })` directly (bypassing `useHauntBridge`, which is wired to `FlowState.screen` and would need `'possession'` added to its quiet-screens list otherwise — simpler to drive `hauntPlayer.update` directly from `usePossession`, the same way `useBeacon`/`Beacon.tsx` do not route through `useHauntBridge` either).

### `apps/web/src/logic/possession-storage.ts`

```ts
export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export const LEVEL_KEY = 'screech.possession.level';
export function seenKey(tier: Tier): string;   // `screech.possession.seen.${tier}`
export function demonKey(level: Level): string; // `screech.possession.demon.${level}`
export function bestKey(level: Level): string;  // `screech.possession.best.${level}`

export function parseLevel(raw: string | null): Level;              // default 'novice'
export function serializeLevel(level: Level): string;

export function parseSeenList(raw: string | null, tier: Tier): readonly string[]; // [] on anything invalid; filters IDs not in RIDDLE_BANK for that tier (16.6)
export function serializeSeenList(ids: readonly string[]): string;  // JSON array

export function parseDemonName(raw: string | null, level: Level): string | null; // null if missing/invalid/not in that Level's NAME_LISTS
export function serializeDemonName(name: string): string;

export function parseBestTimeMs(raw: string | null): number | null; // null if missing/invalid/non-finite/negative
export function serializeBestTimeMs(ms: number): string;
```

Each parser is total and never throws (`JSON.parse` wrapped in `try`/`catch`, returning the stated default), following `seance-storage.ts`'s `parseHostRecord` pattern exactly. `usePossession` wraps every `localStorage.getItem`/`setItem` call in its own `try`/`catch` (Requirement 16.5), matching `getOrCreateDeviceId`'s try/catch-and-continue style, so a throwing storage backend degrades to in-memory values silently.

### `apps/web/src/logic/flow.ts` (extended)

```ts
export type Screen = /* existing values */ | 'possession';

export type FlowEvent =
  | /* existing events */
  | { readonly type: 'openPossession' }
  | { readonly type: 'closePossession' };
```

`openPossession`/`closePossession` are added with the exact same guard shape as `openHuntSetup`/`closeHuntSetup` (only from `'awaken'`/`'speak'`, only when `!transmitting && !listening`, sets/reads `huntReturn`) — reusing `huntReturn` as the generic "which screen opened this sub-mode" field, as decided above. `canTransmit`/`canListen` are untouched; Possession's own screech/listen loop runs entirely inside `usePossession`, outside `FlowState`, exactly as the Beacon loop runs outside it today.

### `apps/web/src/ui/hooks/usePossession.ts`

```ts
export interface PossessionDeps {
  readonly unlockAudio: () => Promise<UnlockOutcome>;
  readonly ensureRunning: () => Promise<void>;
  readonly currentContext: () => AudioContext | null;
  readonly loadEngine: typeof loadEngine;
  readonly openMic: typeof openMic;
  readonly startCapture: typeof startCapture;
  readonly playWaveform: typeof playWaveform;
  readonly hauntPlayer: Pick<HauntPlayer, 'update' | 'play'>;
  readonly storage: StorageLike | null;
  readonly now: () => number;        // performance.now()-style monotonic clock (Requirement 9.1/14)
  readonly random: () => number;
}

export type PossessionView =
  | { readonly phase: 'start'; /* level choice, QR props, start(), error */ }
  | { readonly phase: 'table'; /* game state projection, countdowns, notice */ }
  | { readonly phase: 'end'; /* outcome, demon name, times, playAgain(), leave() */ };

export function usePossession(deps?: Partial<PossessionDeps>): PossessionView;
```

This hook is the only place that touches the browser: it sequences `unlockAudio` → `openMic`/`startCapture` (Requirement 2.8–2.11), drives the screech/repeat/Final_Wait timers (Requirement 11, same `setInterval`-plus-`now()` polling style as `useBeacon`'s `TICK_MS` loop), applies the Echo_Guard/Decode_Pause gates before calling `possessionRoute`, calls `answerMatches`/`pickReplacement`/`pickDemonName` and feeds their results into `possessionReducer` as events, and persists to `possession-storage.ts` after every state change that Requirement 16 requires to be saved (Seen_Lists after each first screech, Demon_Name at game start, Best_Time at game end). It composes `useAudioSession`-equivalent capture lifecycle logic inline rather than depending on the `AudioSessionApi` type, because that type's `listenStatus`/`startListening` contract is designed around the Speak/Listen exclusion and the "stop capture before showing Reveal" flow that Possession does not share (Possession keeps the mic open throughout, Requirement 10.11); reusing the *functions* (`openMic`, `startCapture`) but not the *hook* avoids forcing an exclusion model onto a loop that has none.

### Screens

- `apps/web/src/ui/screens/possession/PossessionStart.tsx`: Level_Choice (3 buttons), `SetupQr` with the Site_Address, the localhost note (2.5) computed from `window.location.hostname`, the volume/level-description note, the Start_Tap button, retry-on-failure messaging — all from `usePossession`'s `'start'` view, following `Awaken.tsx`'s button/messaging layout conventions (`btn hit`, `note is-error panel`, `role="alert"`).
- `apps/web/src/ui/screens/possession/PossessionTable.tsx`: "IT SPEAKS"/"IT LISTENS" line, Round_Line, three Seal glyphs, Possession_Meter (reusing the `KIIMeter`-style "N of M" text-plus-bar convention already used elsewhere), Fragments display (positioned or reveal-order per `fragmentDisplay`), hint line, countdown, polite live region (`aria-live="polite"`) wrapping the changing lines per Requirement 18.7.
- `apps/web/src/ui/screens/possession/PossessionEnd.tsx`: EXORCISED/POSSESSED, Demon_Name, "demon N of 72" via `GOETIA_NUMBERS`, Game_Time as `m:ss`, Best_Time, "New best", Play again / Leave controls, the glitch/calming animation gated by `useMotion().reduced` exactly like `Reveal.tsx`/`ExorciseToggle` gate their own motion.

### `apps/web/src/ui/screens/Reveal.tsx` (extended: Reply_Control)

```ts
export const LABEL_REPLY = 'Reply';
```

A new button, shown only `payload.type === 'text'`, placed above the two existing Back buttons (Requirement 17.1). Its handler dispatches a new Flow_Reducer event:

```ts
// flow.ts addition
| { readonly type: 'replyFromReveal' }
```

```ts
// flowReducer addition, alongside the existing 'back' case
case 'replyFromReveal':
  if (state.screen !== 'reveal') return state;
  return { ...state, screen: 'speak', listening: false, received: null, notice: null };
```

This is deliberately *not* the same transition as `back({ target: 'speak' })`: `back` returns to Listen when `canListen(state)` holds (see `leaveToSpeak`/`huntToListen` branching in the existing reducer), whereas Requirement 17.2 requires the Reply_Control to open Speak unconditionally. The draft itself (selecting the text Tarot_Card with an empty text field, Requirement 17.2–17.3) is **not** flow state — `useDraft` already lives above the screen switch in `App.tsx` and is untouched by screen transitions, so `App.tsx`'s Reply handler additionally calls `draft.update((d) => ({ ...d, selected: 'text', text: '' }))` before dispatching `replyFromReveal`, leaving every other Tarot_Card's draft fields (`url`, `wifi`, `contact`) unchanged, exactly as Requirement 17.3 asks.

## Data Models

### In-memory game state (owned by `usePossession`, backed by `possession-game.ts`)

```mermaid
classDiagram
  class PossessionGameState {
    level: Level
    phase: PossessionPhase
    seals: 0..3
    revealedFragments: Array
    strikes: number
    penaltiesMs: number
    startedAtMs: number
    endedAtMs: number?
    outcome: running|won|lost
    seenLists: SeenLists
  }
  class RoundState {
    riddle: Riddle
    wrongAnswers: 0..2
    hint: string?
    screechCount: number
    shownRiddleIds: string[]
    shownCategories: Category[]
  }
  class NamePhaseState {
    demonName: string
    fragments: Tuple3
    fragmentOrder: Tuple3
  }
  PossessionGameState --> RoundState
  PossessionGameState --> NamePhaseState
```

`usePossession` additionally keeps the three pre-picked riddles for the current game (`readonly [Riddle, Riddle, Riddle]` from `pickRiddles`'s result at `'start'`) and an index into them, so "move to the next Round" after a correct answer is just `index += 1` with the riddle taken from this pre-picked array rather than re-invoking the picker — this keeps `possessionReducer` free of picker calls entirely for the *initial* three riddles, and only replacement riddles (after a loss) flow in through the `'replacementChosen'` event, since a replacement cannot be known in advance (Requirement 6.6 depends on which riddle was just lost).

### Riddle Bank constant shape

Exactly as given in Appendix A; `RIDDLE_BANK[i].primaryAnswer` and `.alternatives` are stored lowercase as written (`candle`, not `Candle`), since `possession-hints.ts` capitalises on demand and `possession-match.ts` normalises on demand — storing one canonical case avoids a second source of truth for casing.

### Name lists and Goetia numbers

```ts
export const NAME_LISTS = {
  novice: ['Bael','Amon','Buer','Ipos','Bune','Gaap','Raum','Caim'],
  adept: ['Marbas','Botis','Furfur','Stolas','Vepar','Zagan','Orias','Murmur'],
  nightmare: ['Andromalius','Andrealphus','Decarabia','Dantalion','Marchosias','Naberius','Amdusias','Forneus'],
} as const;
```

Kept exactly as written in Requirement 7.1/Appendix B, per the Ars Goetia verification above (no change needed) and per Open Point 1's default (keep Forneus, 7 letters, state the Nightmare rule as "7 or more letters").

### `localStorage` keys (Requirement 16, assumption 21)

| Key | Shape | Default when missing/invalid |
| --- | --- | --- |
| `screech.possession.level` | `'novice' \| 'adept' \| 'nightmare'` | `'novice'` |
| `screech.possession.seen.easy` / `.medium` / `.hard` | JSON array of riddle IDs | `[]` |
| `screech.possession.demon.<level>` | one Demon_Name string | `null` (no exclusion) |
| `screech.possession.best.<level>` | whole-millisecond integer as a string | `null` (no Best_Time) |

### Wire format (unchanged)

Possession sends only `text` Payloads through the existing `encode()`/`decode()`; no new frame field, no new flag, no new type byte. The longest Riddle_Packet (H8, 65 bytes of text) and the "SPEAK MY NAME" Packet (15 bytes of text) both sit far under `SIZE_CAP` (140) and under `MAX_UNSEALED_BODY` (137) with the standard `UNSEALED_OVERHEAD`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Reflection on redundant properties

Starting from the prework above, several acceptance criteria describe the same underlying rule from different angles and are combined into one property each, to avoid testing the same mechanism twice with two near-identical generators:

- **6.1 (tier order), 6.2 (category distinctness) and 6.6 (replacement rules)** are all special cases of the single invariant **6.7** already states explicitly ("pairwise different Categories, pairwise different IDs, matching Tier_Pattern"), applied either to the initial pick or to a pick-plus-replacement sequence. One property (Property 5) covers all four criteria by generating sequences of initial picks and lost-round replacements together.
- **6.3 (don't repeat seen riddles when an alternative exists) and 6.8 (do return unseen riddles when available)** are the negative and positive phrasing of one rule. One property (Property 6).
- **5.3 (typo match for ≥5-letter sources) and 5.5 (no match beyond one edit)** are the two sides of the same boundary, already generalized by **5.9**, which is written as the property for both directions at once (Property 2).
- **5.7, 5.8 and 5.10** (bank round-trip on Primary_Answer/Alternatives, pluralisation, and the Demon_Name variant of the same rule) share one mechanism — "every intended candidate of a Candidate_Set matches" — and are combined into one property parameterised over riddle-candidates and name-candidates alike (Property 3).
- **9.2, 9.3, 9.4, 9.12, 9.13, 9.14 and 9.16** are exactly the criteria **9.17** already names as one combined invariant property over generated event sequences (Property 9).
- **9.15** (ignore events after the game ends) is exactly what **9.18** already states as the idempotence property (Property 10).
- **8.1 and 8.2** are the specific structural facts that **8.3** already states as one property over the whole bank, generalised here to arbitrary ASCII words (Property 7).
- **4.6** (category is one of the eight) is folded into the bank-integrity property **Property 1** alongside 4.3/4.4, since all three are "for all riddles in the bank, some per-riddle field predicate holds," checked by one property with several conjuncts rather than three near-identical ones.

### Property 1: Riddle Bank integrity

For any two distinct riddles in the Riddle_Bank, their IDs differ and their normalised Primary_Answers differ; and for any riddle in the Riddle_Bank, every one of its text fields (ID, category, primary answer, every alternative, riddle text) contains only ASCII characters, and its category is one of the eight Categories.

**Validates: Requirements 4.3, 4.4, 4.6**

### Property 2: Riddle Packet round-trip

For any riddle in the Riddle_Bank, building a `text` Packet from its Riddle_Text with `encode()` produces a Packet of at most 70 bytes, and `decode()` of that Packet returns a `text` payload whose text equals the original Riddle_Text.

**Validates: Requirements 4.5**

### Property 3: Typo boundary is exactly edit-distance 1, gated by source length

For any Candidate_Set member (from any riddle's Primary_Answer/Alternatives/pluralisations, or from any Demon_Name) whose un-suffixed source word has 5 or more letters, and for any single insertion, deletion or substitution applied to that member, the Answer_Matcher returns a match; and for any Candidate_Set member whose source word has fewer than 5 letters, and for any single-letter edit of that member that is not itself a member of the same Candidate_Set, the Answer_Matcher returns no match.

**Validates: Requirements 5.3, 5.5, 5.9, 5.10**

### Property 4: Candidate Set membership always matches

For any riddle in the Riddle_Bank, the Answer_Matcher returns a match for the riddle's Primary_Answer, for every one of its Alternatives, for the Primary_Answer with `s` appended, and for the Primary_Answer with `es` appended; and for any Demon_Name in the three Name_Lists, the Answer_Matcher (with no Alternatives) returns a match for the Demon_Name itself.

**Validates: Requirements 5.7, 5.8, 5.10**

### Property 5: Empty-after-normalisation replies never match

For any string made only of ASCII white space, ASCII punctuation, or a single leading article (`a`, `an`, `the`) with nothing else, the Answer_Matcher returns no match against any Candidate_Set.

**Validates: Requirements 5.4**

### Property 6: Case and punctuation do not change the verdict

For any reply string and any riddle or Demon_Name, changing the letter case of the reply and inserting any amount of ASCII punctuation or white space between or around its letters does not change whether the Answer_Matcher returns a match.

**Validates: Requirements 5.6**

### Property 7: Riddle Picker respects the Level, categories and IDs across a game

For any Level, any random source and any Seen_Lists, calling the Riddle_Picker to pick the initial three riddles and then, for a sequence of simulated lost rounds, calling it to pick replacements, the Tier of each riddle returned matches the Tier_Pattern position it was drawn for, no two riddles returned in the same game share a Category, and no two riddles returned in the same game share an ID.

**Validates: Requirements 6.1, 6.2, 6.6, 6.7**

### Property 8: Unseen-riddle availability and seen-list reset

For any Tier and any Seen_List that still leaves at least one unseen riddle of that Tier in a Category not yet used in the game, the Riddle_Picker returns an unseen riddle; and for any Tier and any Seen_List in which no unseen riddle of that Tier remains in an unused Category, the Riddle_Picker returns a riddle of that Tier together with an empty Seen_List for that Tier.

**Validates: Requirements 6.3, 6.4, 6.8**

### Property 9: Riddle Picker never stalls across repeated games

For any Level and any sequence of repeated games played against one persisted Seen_List store (each game's returned Seen_Lists feeding into the next game's input), the Riddle_Picker always returns three riddles matching the Level's Tier_Pattern, for every game in the sequence.

**Validates: Requirements 6.9**

### Property 10: Riddle Picker is deterministic

For any Level, any Seen_Lists and any random source, calling the Riddle_Picker twice with identical arguments returns identical riddles and identical updated Seen_Lists.

**Validates: Requirements 6.10**

### Property 11: Demon Name selection stays in the Level's list and excludes the last name

For any Level, any random source and any name previously stored for that Level (or none), the chosen Demon_Name is a member of that Level's Name_List, and differs from the previously stored name whenever one was given.

**Validates: Requirements 7.2**

### Property 12: Name Splitter round-trip and balance

For any ASCII letter string of 3 or more letters, splitting it into three Fragments and joining the Fragments back together in order reproduces the original string exactly, each Fragment is non-empty, and no two Fragments differ in length by more than one letter, with the longer Fragments appearing first.

**Validates: Requirements 7.3, 7.4**

### Property 13: Name List integrity

For any of the three Name_Lists, it holds exactly eight names, and every name in every list contains only ASCII letters.

**Validates: Requirements 7.7**

### Property 14: Hint structure matches the Primary_Answer's letters

For any Primary_Answer (including every one in the Riddle_Bank), the pattern hint has exactly as many space-separated tokens as the Primary_Answer has letters, its first and last tokens are the Primary_Answer's first and last letters in capitals, and every other token is a single underscore; and the first-letter hint equals the Primary_Answer's first letter in capitals.

**Validates: Requirements 8.1, 8.2, 8.3**

### Property 15: Possession_Game invariants hold for every event sequence

For any Level, any seeded random source and any sequence of valid Possession_Game events, after applying the sequence to the reducer: the number of broken Seals never exceeds 3; the number of Strikes never exceeds the Level's Strike_Limit; no Riddle is screeched more times than the Level's Screech_Limit; the game ends as won only when all three Seals are broken and the Demon_Name has been answered correctly; the game ends as lost only when the Strikes equal the Strike_Limit (and does so immediately whenever they do, in any phase); and the final Game_Time equals the Elapsed_Time plus 30 000 ms for every Lost_Round.

**Validates: Requirements 9.2, 9.3, 9.4, 9.12, 9.13, 9.14, 9.16, 9.17**

### Property 16: Possession_Game outcome is exclusive and stable once ended

For any sequence of valid Possession_Game events, the resulting state has exactly one of `running`, `won` or `lost` as its outcome; and for any state whose outcome is not `running`, applying any further event returns that same state unchanged.

**Validates: Requirements 9.15, 9.18**

### Property 17: Stored_Value parsers are total and never throw

For any string (including malformed, truncated or foreign-shaped input), parsing it as a Level, a Seen_List, a Demon_Name or a Best_Time never throws and always returns a value of the correct type, falling back to the stated default on anything invalid; and a parsed Seen_List never contains an ID that is not in the Riddle_Bank for that Tier.

**Validates: Requirements 16.2, 16.3, 16.6**

### Property 18: Stored_Value round-trip

For any valid Level, Seen_List, Demon_Name (from any Name_List) or Best_Time (any non-negative integer number of milliseconds), serialising the value and then parsing the result returns a value equal to the original.

**Validates: Requirements 16.4**

## Error Handling

- **Audio/mic failure at Start_Tap** (Requirement 2.9): the same plain-words messages Awaken already shows (`MSG_UNLOCK_FAILED`, mic-denied/blocked text from `mic-messages.ts`) are reused verbatim on the Start_Screen; the Start_Screen stays open and offers a retry tap, matching Awaken's retry pattern exactly (no new message strings for this case).
- **Mic loss mid-game** (Requirement 25): `usePossession` wires the same `onMicLost` handler shape `Listen.tsx` uses; on loss it shows a plain message and a tap control that calls `openMic`/`startCapture` again without resetting `PossessionGameState` — the Game_Clock (driven by `now()`, not by capture) keeps running regardless.
- **`localStorage` throws** (Requirement 16.5): every read/write in `usePossession` is wrapped in `try`/`catch`; a throw is treated as "no stored value" for reads and "not persisted" for writes, with no visible error, exactly as `seance-storage.ts`'s `createHostRecordStore`/`saveLastName` already degrade.
- **Sound generator failure** (`hauntPlayer.play` returns `started: false`): Possession does not retry or block on this; the Decode_Pause still runs its fixed 2 s window regardless of whether the sound actually played, so a sound failure degrades to "a silent 2 s pause" rather than breaking game timing.
- **Decode failure / multipart / wrong-type Packet** (Requirement 10.8–10.9): classified by `possessionRoute`; a decode failure or multipart result is silently ignored (no note, no game event); a non-`text` type shows "The demon only hears words." and gives the Possession_Game no answer event.
- **QR code cannot be drawn** (Requirement 2.6): `SetupQr`'s existing fallback (link text plus the "could not be drawn" message) is reused unchanged; no new error path.
- **Possession_Game receives an event after it has ended** (Requirement 9.15): not an error — `possessionReducer` defines this as a no-op return of the same state, covered by Property 16 above, so `usePossession` can keep dispatching late-arriving events (e.g. a Packet decoded just as the Final_Wait expired) without special-casing them.

## Testing Strategy

**Dual approach.** Property tests (fast-check, ≥100 iterations each, one test per property above) validate every universal rule in the pure logic modules (`possession-bank.ts`, `possession-match.ts`, `possession-pick.ts`, `possession-names.ts`, `possession-split.ts`, `possession-hints.ts`, `possession-game.ts`, `possession-storage.ts`). Unit tests cover concrete examples the brief calls out by name (MARBAS → MA, RB, AS; BAEL → BA, E, L; `candle` → `C _ _ _ _ E`), the fixed Level_Settings table, the Riddle_Bank's exact 60-entry transcription and tier/category counts (Requirement 4.1, 4.2, 4.7 — fixed-data checks, not generated properties), the Possession_Game's named transition rules (9.5–9.11, correct answer / wrong answer / loss / name phase / strike-ends-game as concrete scenarios), the Reply_Control and the new Flow_Reducer events, and integration-style tests for the screens, the screech/listen loop timing, the Quiet_State exception, and the QR/localhost note.

**Property test tagging.** Each property test is tagged in a comment referencing its design property, in this format:

```ts
// Feature: possession, Property 1: Riddle Bank integrity
```

**Property-based testing library.** `fast-check`, matching every other `apps/web`/`packages/core` property test; no PBT implementation is written from scratch.

**Architecture scan reuse.** `apps/web/tests/architecture.test.ts` is extended (not replaced) so its existing logic-module scan also flags `localStorage`, `Date.now()`, `Math.random()` and `performance.now()` referenced directly (rather than taken as a parameter) inside any `possession-*.ts` file — enforcing Requirements 5.11 and 9.1 without a new test file.

**Non-PBT areas.** The Start/Table/End screens, the theme/motion/accessibility rules (Requirement 18), the offline/no-network and no-audio-file checks (Requirement 19, reusing the existing `check-no-audio` script unchanged since Possession adds no audio file), and the screech/repeat/timeout wiring (Requirement 10, 11) are UI rendering, static configuration or side-effect timing concerns outside PBT's scope per the workflow's own guidance; they get example-based unit and integration tests, following the existing `tests/ui/*.test.tsx` and `tests/logic/flow.test.ts` conventions in this codebase (e.g. `tests/ui/hunt-entry.test.tsx`, `tests/ui/seance-host.test.tsx` as the closest existing analogues for `tests/ui/possession-start.test.tsx` etc.).

**Test location.** All new tests live under `apps/web/tests/logic/possession-*.test.ts` (unit) and `apps/web/tests/logic/possession-*.property.test.ts` (property), with screen/integration tests under `apps/web/tests/ui/possession-*.test.tsx`, run with `pnpm test` (Vitest), per assumption 26.

## Notes for the Task-Writing Phase

- Dependency order mirrors the Architecture diagram: `possession-levels.ts` and `possession-bank.ts` have no internal dependencies and come first; `possession-match.ts`, `possession-split.ts`, `possession-hints.ts` and `possession-names.ts` depend only on the bank/levels constants; `possession-pick.ts` depends on the bank and levels; `possession-game.ts` depends on all of the above plus `possession-storage.ts`'s types (not its I/O); `possession-route.ts` and `haunt-rules.ts`'s extension are independent of the game reducer; `flow.ts`'s extension is independent of everything else in `logic/`; `usePossession.ts` depends on every logic module plus the audio modules; the screens depend on `usePossession.ts` and `flow.ts`.
- Per the workflow's dependency-wave rule, every test task for a module (unit or property) must be placed in a wave strictly after the wave that implements that module, and a module's own implementation task must never share a wave with a task that imports it (e.g. `possession-game.ts`'s implementation cannot share a wave with `possession-pick.ts`'s implementation if the former imports the latter's types even before the latter is "done" — the task list should implement in the dependency order above and place each module's tests one wave later than its implementation, never alongside it).
- Every test task is required; the task list must contain no optional (`*`) task, per Requirement 20.4.
