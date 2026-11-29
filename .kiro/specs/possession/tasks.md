# Implementation Plan: Possession

## Overview

Possession is built from pure logic modules in `apps/web/src/logic/possession-*.ts`, then one hook (`usePossession`), then three screens and a container, then wiring into `App.tsx`, the Awaken/Speak screens and the Reveal screen. All code is TypeScript (strict, no `any`). Every module takes clocks, storage and random sources as parameters. Modules are implemented in the design's dependency order, and every test task sits in a later wave than the module it tests. All test tasks are required.

Tests live in `apps/web/tests/logic/possession-*.test.ts` (unit), `apps/web/tests/logic/possession-*.property.test.ts` (fast-check, at least 100 runs, tagged `// Feature: possession, Property N: ...`) and `apps/web/tests/ui/possession-*.test.tsx` (screens).

## Tasks

- [x] 1. Level settings and riddle bank
  - [x] 1.1 Create `possession-levels.ts`
    - Define `Level`, `Tier`, `HintRule`, `LevelSettings` and the constant `LEVEL_SETTINGS` exactly as in the Requirement 3 table (Tier_Pattern, Screech_Limit, Hint_Plan, Strike_Limit, name length bounds, Fragment_Display)
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 1.2 Create `possession-bank.ts`
    - Define `Category`, `Riddle`, the literal `RIDDLE_BANK` of the 60 riddles of Appendix A in order, `riddlesByTier` and `riddleById`
    - Store primary answers and alternatives lowercase as written, ASCII only
    - _Requirements: 4.1, 4.2, 4.4, 4.6, 4.7_

  - [x] 1.3 Write unit tests for levels and bank
    - Check the Level_Settings table values, the 25/20/15 tier counts, the IDs E1 to H15, at least 6 categories per tier, and that the longest Riddle_Packet is 68 bytes
    - _Requirements: 3.1, 4.1, 4.2, 4.7, 20.2_

  - [x] 1.4 Write property test for bank integrity
    - **Property 1: Riddle Bank integrity**
    - **Validates: Requirements 4.3, 4.4, 4.6**

  - [x] 1.5 Write property test for Riddle Packet round-trip
    - **Property 2: Riddle Packet round-trip**
    - **Validates: Requirements 4.5**

- [x] 2. Answer matcher
  - [x] 2.1 Create `possession-match.ts`
    - Implement `normalise`, `candidatesForRiddle`, `candidatesForName`, `levenshteinAtMost1` and `answerMatches` returning `'exact' | 'typo' | 'none'`
    - Empty normalised reply returns `'none'` before any edit-distance check; typo matching only for candidates with 5 or more source letters; pure, no clock, storage or random
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.8, 5.10, 5.11_

  - [x] 2.2 Write unit tests for the matcher
    - Cover articles, hyphens and apostrophes (`Jack-o'-lantern`), plurals, a neighbour swap not matching, the 4-letter versus 5-letter typo gate, empty and punctuation-only replies
    - _Requirements: 5.1, 5.3, 5.4, 5.5, 20.2_

  - [x] 2.3 Write property test for the typo boundary
    - **Property 3: Typo boundary is exactly edit-distance 1, gated by source length**
    - **Validates: Requirements 5.3, 5.5, 5.9, 5.10**

  - [x] 2.4 Write property test for candidate-set membership
    - **Property 4: Candidate Set membership always matches**
    - **Validates: Requirements 5.7, 5.8, 5.10**

  - [x] 2.5 Write property test for empty-after-normalisation replies
    - **Property 5: Empty-after-normalisation replies never match**
    - **Validates: Requirements 5.4**

  - [x] 2.6 Write property test for case and punctuation invariance
    - **Property 6: Case and punctuation do not change the verdict**
    - **Validates: Requirements 5.6**

- [x] 3. Demon names, name splitter and hints
  - [x] 3.1 Create `possession-names.ts`
    - Define `NAME_LISTS`, `GOETIA_NUMBERS` (Appendix B) and `pickDemonName(level, excludeName, random)`
    - _Requirements: 7.1, 7.2, 7.6, 7.7_

  - [x] 3.2 Create `possession-split.ts`
    - Implement `splitName` with base `floor(n / 3)` and one extra letter for each of the first `n mod 3` fragments
    - _Requirements: 7.3, 7.4_

  - [x] 3.3 Create `possession-hints.ts`
    - Implement `firstLetterHint` and `patternHint` (`candle` gives `C _ _ _ _ E`)
    - _Requirements: 8.1, 8.2_

  - [x] 3.4 Write unit tests for names, splitter and hints
    - Examples: MARBAS to MA, RB, AS; BAEL to BA, E, L; `candle` to `C _ _ _ _ E`; the three name lists and their Goetia numbers; Nightmare names have 7 or more letters
    - _Requirements: 7.1, 7.3, 7.6, 8.1, 8.2, 20.2_

  - [x] 3.5 Write property test for Demon Name selection
    - **Property 11: Demon Name selection stays in the Level's list and excludes the last name**
    - **Validates: Requirements 7.2**

  - [x] 3.6 Write property test for the Name Splitter
    - **Property 12: Name Splitter round-trip and balance**
    - **Validates: Requirements 7.3, 7.4**

  - [x] 3.7 Write property test for Name List integrity
    - **Property 13: Name List integrity**
    - **Validates: Requirements 7.7**

  - [x] 3.8 Write property test for hint structure
    - **Property 14: Hint structure matches the Primary_Answer's letters**
    - **Validates: Requirements 8.1, 8.2, 8.3**

- [x] 4. Riddle picker
  - [x] 4.1 Create `possession-pick.ts`
    - Implement `SeenLists`, `pickRiddles` and `pickReplacement` on one shared unexported `pickOne` with explicit exclude-ID and exclude-category parameters
    - Draw from unseen riddles in unused categories; when none exist, reset that tier's seen list and draw from unused categories without repeating a riddle of the current game; take `random` as a parameter
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6, 6.10_

  - [x] 4.2 Write unit tests for the picker
    - Cover tier order per Level, a fully seen tier resetting, replacement avoiding shown riddles and categories
    - _Requirements: 6.1, 6.4, 6.6, 20.2_

  - [x] 4.3 Write property test for picker invariants across a game
    - **Property 7: Riddle Picker respects the Level, categories and IDs across a game**
    - **Validates: Requirements 6.1, 6.2, 6.6, 6.7**

  - [x] 4.4 Write property test for unseen availability and reset
    - **Property 8: Unseen-riddle availability and seen-list reset**
    - **Validates: Requirements 6.3, 6.4, 6.8**

  - [x] 4.5 Write property test for repeated games
    - **Property 9: Riddle Picker never stalls across repeated games**
    - **Validates: Requirements 6.9**

  - [x] 4.6 Write property test for determinism
    - **Property 10: Riddle Picker is deterministic**
    - **Validates: Requirements 6.10**

- [x] 5. Stored values
  - [x] 5.1 Create `possession-storage.ts`
    - Define `StorageLike`, the key builders (`LEVEL_KEY`, `seenKey`, `demonKey`, `bestKey`) and total, never-throwing `parse*`/`serialize*` functions for Level, Seen_List, Demon_Name and Best_Time
    - Seen_List parsing drops IDs not in the bank for that tier; defaults: `novice`, `[]`, `null`, `null`
    - _Requirements: 16.1, 16.2, 16.6_

  - [x] 5.2 Write unit tests for storage parsers
    - Cover missing, malformed, wrong-type and foreign-ID inputs and the key names
    - _Requirements: 16.1, 16.2, 16.6, 20.2_

  - [x] 5.3 Write property test for parser totality
    - **Property 17: Stored_Value parsers are total and never throw**
    - **Validates: Requirements 16.2, 16.3, 16.6**

  - [x] 5.4 Write property test for storage round-trip
    - **Property 18: Stored_Value round-trip**
    - **Validates: Requirements 16.4**

- [x] 6. Packet router and Quiet_State exception
  - [x] 6.1 Create `possession-route.ts`
    - Implement `possessionRoute(result, lastSentBytes, decodedBytes)` returning `answer`, `wrong-type` or `ignore`; decode failure, multipart and byte-identical self-echo are `ignore`; never throws, no clock
    - _Requirements: 10.5, 10.7, 10.8, 10.9_

  - [x] 6.2 Extend `haunt-rules.ts` with `decodePaused`
    - Add the optional `decodePaused` field to `QuietInputs`; when set, `quietState` returns `false`; existing call sites stay unchanged
    - _Requirements: 14.3, 14.4_

  - [x] 6.3 Write unit tests for the router
    - Cover text answer, each non-text type, decode failure, multipart and self-echo
    - _Requirements: 10.5, 10.8, 10.9_

  - [x] 6.4 Write unit tests for the Quiet_State exception
    - Cover `decodePaused` forcing `false` with an open capture, and unchanged results for every existing input combination
    - _Requirements: 14.3, 14.4_

- [x] 7. Flow reducer extension
  - [x] 7.1 Extend `flow.ts`
    - Add the `'possession'` screen and the events `openPossession`, `closePossession` (same guards and `huntReturn` use as `openHuntSetup`/`closeHuntSetup`) and `replyFromReveal` (reveal to speak, `listening: false`, `received: null`, `notice: null`)
    - _Requirements: 1.3, 1.4, 1.6, 17.2_

  - [x] 7.2 Write unit tests for the new flow events
    - Cover open from Awaken and Speak, refusal while listening or transmitting, return to the screen it came from, and `replyFromReveal` going to Speak unconditionally
    - _Requirements: 1.3, 1.4, 1.6, 17.2, 20.3_

- [x] 8. Game reducer
  - [x] 8.1 Create `possession-game.ts`
    - Implement the state types, `possessionReducer(state, event, settings)` with events `start`, `screechStarted`, `screechEnded`, `answer`, `nameAnswer`, `finalWaitElapsed` and `replacementChosen`, and the helper `gameTimeMs`
    - Seals, strikes, screech limit, 30 000 ms penalty per lost round, immediate loss at the Strike_Limit in any phase, no-op once ended; every event carries `nowMs`
    - _Requirements: 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.13, 9.14, 9.15, 9.16_

  - [x] 8.2 Write unit tests for the game reducer
    - Concrete scenarios: correct answer, wrong answer with hints per Level, third wrong answer, final wait, name phase win, wrong name adding a strike with no penalty, strike limit ending the game, events after the end
    - _Requirements: 8.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.15, 20.2_

  - [x] 8.3 Write property test for game invariants
    - **Property 15: Possession_Game invariants hold for every event sequence**
    - **Validates: Requirements 9.2, 9.3, 9.4, 9.12, 9.13, 9.14, 9.16, 9.17**

  - [x] 8.4 Write property test for outcome exclusivity and stability
    - **Property 16: Possession_Game outcome is exclusive and stable once ended**
    - **Validates: Requirements 9.15, 9.18**

- [x] 9. Architecture scan
  - [x] 9.1 Extend `apps/web/tests/architecture.test.ts`
    - For every `possession-*.ts` in `src/logic`, fail on React imports, Web Audio names, and bare `localStorage`, `Date.now`, `Math.random` or `performance.now` references
    - _Requirements: 5.11, 9.1, 20.5_

- [x] 10. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Possession hook
  - [x] 11.1 Create `apps/web/src/ui/hooks/usePossession.ts`
    - Define `PossessionDeps` and `usePossession(deps?)` returning the `start`, `table` and `end` views
    - Start_Tap: `unlockAudio` and `openMic`/`startCapture` inside the tap, same plain-words failures as Awaken, retry; read the sample rate from the AudioContext
    - Loop: screech, listen, 20 s repeat, 30 s final wait, countdowns, Echo_Guard (screech plus 500 ms), 2 s Decode_Pause, `possessionRoute`, `dedupeStep` (5 s), `answerMatches`, `pickRiddles`/`pickReplacement`/`pickDemonName`, name phase and "SPEAK MY NAME" repeat, mic-loss message with restart
    - Reaction sounds `sealed-thud`, `broken-crackle`, `whisper`; `awaken` on POSSESSED; skip sound and pause when sound is off or the context is not running; drive `hauntPlayer.update` with `quietState` and `decodePaused`
    - Persist level, seen lists (first screech), demon name (start) and best time (won game); every storage call wrapped in try/catch; stop screech, mic and timers on end and on leave
    - _Requirements: 1.5, 2.2, 2.3, 2.8, 2.9, 2.10, 2.11, 6.5, 7.2, 7.5, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.10, 10.11, 10.12, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 13.1, 13.3, 13.4, 13.5, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 15.3, 15.4, 15.5, 15.7, 15.8, 16.5, 19.1, 19.2_

  - [x] 11.2 Write unit tests for the hook with injected deps
    - Fake clock, random and audio deps; cover start failure and retry, screech then listen, repeat at 20 s, final wait loss, echo guard and pause ignoring packets, wrong-type note, mic loss, best-time storing, throwing storage, cleanup on leave
    - _Requirements: 2.9, 10.4, 10.6, 10.8, 11.1, 11.6, 14.5, 14.6, 15.3, 16.5_

- [x] 12. Screens
  - [x] 12.1 Create `screens/possession/PossessionStart.tsx`
    - Level_Choice (three buttons, at least 44 px), `SetupQr` with the Site_Address and caption, localhost note, QR-failure fallback text, volume note and level descriptions, Start_Tap button, error with retry, Exorcise_Toggle
    - _Requirements: 2.1, 2.4, 2.5, 2.6, 2.7, 2.9, 18.4, 18.8, 18.9_

  - [x] 12.2 Create `screens/possession/PossessionTable.tsx`
    - "IT SPEAKS" / "IT LISTENS", Round line "Riddle N of 3", three Seals, Possession_Meter with text "Possession N of M", fragments by Fragment_Display, hints, countdowns, "WRONG. IT LAUGHS.", "IT WAS CANDLE.", "30 seconds added", "The demon only hears words.", "Speak my name"; never show riddle text; polite live region; Exorcise_Toggle
    - _Requirements: 3.3, 3.4, 8.4, 10.2, 10.3, 10.8, 11.2, 11.4, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 13.2, 13.4, 18.2, 18.3, 18.5, 18.7, 18.9_

  - [x] 12.3 Create `screens/possession/PossessionEnd.tsx`
    - EXORCISED or POSSESSED, Demon_Name in capitals, "demon N of 72", `m:ss` game time, penalty total, Best_Time, "New best", Play again and Leave controls; glitch (lost) and calming (won) animations off under Reduced_Motion
    - _Requirements: 7.6, 15.1, 15.2, 15.3, 15.6, 15.8, 15.9, 15.10, 18.2, 18.3, 18.5, 18.6_

  - [x] 12.4 Create the `Possession` container and `styles/possession.css`
    - Switch between the three screens on the hook's `phase`; add the stylesheet using the theme tokens (phosphor green for seals and fragments, blood red only for the meter, laugh line and POSSESSED, no emoji, no gradient wash), 390 px portrait up to laptop width
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.10_

  - [x] 12.5 Write UI tests for the three screens
    - Cover Level_Choice and Start_Tap, QR and localhost note, table lines and live region, fragment display per Level, riddle text never shown, end screens for won, lost and Reduced_Motion
    - _Requirements: 2.1, 2.5, 2.6, 12.5, 12.6, 15.1, 15.2, 15.10, 18.7_

- [x] 13. Wire into the app
  - [x] 13.1 Extend `Reveal.tsx` with the Reply_Control
    - Add `LABEL_REPLY = 'Reply'`, shown only for `text` payloads, at least 44 px, above the two Back buttons; calls an `onReply` prop
    - _Requirements: 17.1, 17.4, 17.5_

  - [x] 13.2 Wire `App.tsx`, Awaken and Speak
    - Render the `Possession` container for `screen === 'possession'`; add the Possession_Control (disabled while listening or transmitting, below the Ghost Hunt and Séance controls) to Awaken and Speak
    - On Reply: set the draft to `selected: 'text', text: ''` (other cards unchanged), then dispatch `replyFromReveal`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 17.2, 17.3_

  - [x] 13.3 Write UI tests for the Reply_Control
    - Shown for `text` only, hidden for `url`, `wifi`, `contact`, `checkin`, `hunt-clue`; other Reveal behaviour unchanged
    - _Requirements: 17.1, 17.4, 17.5, 20.3_

  - [x] 13.4 Write UI tests for entry and reply wiring
    - Possession_Control present and disabled states on Awaken and Speak, open and leave returning to the origin screen, Reply opening Speak with an empty text field and other drafts unchanged
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 17.2, 17.3_

- [x] 14. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Every test task is required; no task is marked optional.
- Each property test is a separate sub-task, tagged with its design property number.
- A task never shares a wave with a task whose code it imports or tests.
- Property numbers follow the Correctness Properties list in design.md.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "6.2", "7.1"] },
    { "id": 1, "tasks": ["1.3", "1.4", "1.5", "2.1", "3.1", "3.2", "3.3", "4.1", "6.1", "6.4", "7.2"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "3.4", "3.5", "3.6", "3.7", "3.8", "4.2", "4.3", "4.4", "4.5", "4.6", "5.1", "6.3", "8.1"] },
    { "id": 3, "tasks": ["5.2", "5.3", "5.4", "8.2", "8.3", "8.4", "9.1"] },
    { "id": 4, "tasks": ["10"] },
    { "id": 5, "tasks": ["11.1"] },
    { "id": 6, "tasks": ["11.2", "12.1", "12.2", "12.3", "13.1"] },
    { "id": 7, "tasks": ["12.4", "12.5", "13.3"] },
    { "id": 8, "tasks": ["13.2"] },
    { "id": 9, "tasks": ["13.4"] },
    { "id": 10, "tasks": ["14"] }
  ]
}
```
