# Requirements Document

## Introduction

Possession is a solo game for Screech. One judge plays it with a laptop and a phone, and the game shows Screech sending data both ways through the air. The laptop is possessed. The demon speaks only in screeches. The laptop screeches a riddle as a text Packet. The player's phone hears it on the normal Listen_Screen and spells it on the Ouija board. The player types the answer on the phone and screeches it back from the normal Speak_Screen. The laptop hears the answer and judges it. Three correct answers break three seals and reveal the demon's name in three fragments. Then the demon screeches "SPEAK MY NAME". The player screeches the name back, and the laptop shows EXORCISED with the time. If the possession meter fills first, the laptop shows POSSESSED.

Possession reuses what exists and adds no Packet type and no server use:

- The text Packet, `encode()`, `decode()` and `SIZE_CAP` come from `packages/core` (spec `screech-protocol`). Possession sends and receives only `text` Packets.
- The Awaken_Screen, Speak_Screen, Listen_Screen, Reveal_Screen, Ouija_Spelling, `unlockAudio`, `ensureRunning`, Transmit_Volume, mic capture, the 5-second decode dedupe and the Exorcise_Toggle come from spec `spirit-box-app`. The phone needs no new mode.
- The procedural sounds come from spec `haunting-sounds`. Possession plays only existing Sound_Names unless a new sound is added through that spec's generator and property rules.
- The `qrcode` package, already used by `ActionCard` and `SetupQr`, and the `layoutQr` function in `apps/web/src/logic/qr-layout.ts` draw the start-screen QR code.
- The control placement beside the Ghost Hunt and Séance controls, the Flow_Reducer, and the visual rules come from specs `ghost-hunt` and `seance` and from the ui-theme steering.

Possession amends two rules of earlier specs. First, `haunting-sounds` keeps every sound silent while the app is capturing. Possession listens for the whole game, so the Quiet_State rule needs a Possession-specific exception while decoding is paused (Requirement 14). Second, `spirit-box-app` has no way to open Speak with an empty text field from the Reveal_Screen. Requirement 17 adds the Reply_Control for that.

Possession works fully offline once the page has loaded. It uses no server, no leaderboard, no multiplayer and no sealed Packet.

### Assumptions

The brief leaves the following open. These requirements resolve each point, and the design phase may refine them.

1. **Normalisation order.** The Answer_Matcher splits the reply on white space, drops the first word when that word, reduced to its letters, is `a`, `an` or `the` and at least one other word remains, and then lowercases the rest and removes every character that is not a letter a to z. "Jack-o'-lantern" therefore becomes `jackolantern`, and "the candle" becomes `candle`.
2. **Candidate set.** The candidates of a riddle are the primary answer, each alternative, the primary answer plus `s` and the primary answer plus `es`. Alternatives are not pluralised. Each alternative is normalised with the same rules as a reply.
3. **Typo rule.** One typo is one insertion, one deletion or one substitution of a letter (Levenshtein distance 1). A swap of two neighbouring letters is two edits and does not match. A typo match needs the primary answer or the alternative from which the candidate derives to have 5 or more letters. The plural candidates of a 3-letter or 4-letter primary answer therefore match exactly only.
4. **Answers are judged against the current riddle only.** Bank entries share some words (see Open Point 2). The Answer_Matcher compares a reply with the riddle on the table and with no other riddle.
5. **Uniqueness applies to primary answers only.** The Bank_Integrity rule "unique answers" compares primary answers. The alternatives `moon` (M12), `heart` (M20) and `tomorrow` (H12) repeat primary answers of E6, E9 and M7. The bank stays as written. The three pairs cannot cause a wrong judgement because of assumption 4.
6. **Duplicate alternative.** M14 lists `jack o lantern` as an alternative. After normalisation it equals the primary answer `jackolantern`. The duplicate is harmless and stays.
7. **Fragment order.** The Fragment_Order of a game is a random permutation of the three fragment positions, drawn once when the game starts. The nth correct answer reveals the fragment at position `Fragment_Order[n]`. In Novice the fragments are shown at their real positions, with an underscore for each unrevealed fragment. In Adept and Nightmare the fragments are shown in the order they were revealed, with no positions.
8. **Fragment split.** For a name of length n, the base length is `floor(n / 3)`, and the first `n mod 3` fragments each get one extra letter. A name needs at least 3 letters.
9. **Seen riddles.** A riddle is marked seen when the demon screeches it for the first time. A lost round's riddle is seen. A riddle left on the table by Leave or by a closed tab is also seen.
10. **Category rule.** The brief says each game's three riddles come from 3 different categories. These requirements apply the rule to every riddle the game shows. A replacement riddle after a lost round therefore also avoids the category of every riddle already shown in that game. Every tier has at least 6 categories, and a game shows at most 5 riddles, so a free category always exists.
11. **Exhaustion with the category rule.** The Riddle_Picker chooses among riddles of the tier that are unseen and in an unused category. When none exists, it clears the seen list of that tier and chooses among riddles of the tier in an unused category, never repeating a riddle of the current game.
12. **Timers.** The repeat timer and the final-wait timer start at the later of the end of the last screech and the arrival of the last accepted answer. A wrong answer therefore restarts the timer. An ignored Packet (self-echo, other type, guard period) does not.
13. **Name phase.** The "SPEAK MY NAME" Packet repeats 20 seconds after the later of the end of the last screech and the last accepted answer. The name phase has no screech limit and no timeout. The clock keeps running, and only wrong names add strikes.
14. **Time units.** The Game_Clock counts milliseconds from a monotonic clock (`performance.now()`). The Best_Time store keeps whole milliseconds. Screens show `m:ss`, with the seconds rounded down.
15. **Wrong-answer hint display.** The hint shown after a wrong answer replaces the hint shown before. In Novice the first letter appears after the first wrong answer and the letter pattern after the second. The pattern shows the first and the last letter and an underscore for every letter between them, separated by single spaces.
16. **Reaction sounds.** The brief names reactions but no sounds. The mapping is: seal break uses `sealed-thud`, the laugh after a wrong answer uses `broken-crackle`, and the growth of the possession meter uses `whisper`. These sounds last at most 2.0 s (`SOUND_SPECS`), which fits the 2-second decode pause. No new sound is needed.
17. **Loudest sound.** `awaken` and `sealed-thud` share the highest peak in `SOUND_SPECS` (0.19). POSSESSED uses `awaken`, because its power-on thunk and rising hum are the longest and the final screen needs no decoding. Open Point 3 asks for confirmation.
18. **Quiet_State exception.** WHILE the Possession_Mode has decoding paused, the Haunt_Player treats the app as not quiet even though the microphone is open. Reaction sounds are filtered below 1800 Hz and cannot disturb a Packet, and nothing is decoded during the pause.
19. **Phone cycle.** The phone cannot listen and speak at the same time. The player moves between Listen and Speak by hand. The 20-second repeat gives the phone time to return to Listen before the demon screeches the same riddle again. A new riddle starts as soon as a reaction sound ends, so the player may need to wait for the repeat.
20. **Site address.** The QR code holds `location.origin + location.pathname`, without query and fragment. On a loopback host (`localhost`, `127.0.0.1`, `::1`) a phone cannot open that address, so the start screen says so in plain words.
21. **Storage keys.** The keys are `screech.possession.level`, `screech.possession.seen.<tier>` (a JSON array of riddle IDs), `screech.possession.demon.<level>` (the last demon name) and `screech.possession.best.<level>` (whole milliseconds). A missing, unreadable or invalid value counts as empty, and the game still works when `localStorage` throws.
22. **Randomness.** Every function that chooses at random takes a random source as a parameter, so that property tests run with a seeded source. The UI passes `Math.random`-backed values.
23. **Non-answers.** A decoded Packet that fails `decode()`, a multipart Packet and room noise are ignored without a note. Only a decoded Packet of a type other than `text` shows the note "The demon only hears words."
24. **Repeat decode.** The Possession_Mode reuses the 5-second dedupe window of `apps/web/src/logic/dedupe.ts`, so that one transmission that decodes twice counts as one answer.
25. **Mic loss.** IF the capture stops during a game, THEN the laptop shows a plain message and a tap control that restarts listening. The Game_Clock keeps running.
26. **Test location.** Pure-logic tests live in `apps/web/tests/logic`, use Vitest and fast-check, and run with `pnpm test`.

### Open Points for the User

These points conflict with the brief or are not decided by it. The requirements contain a default for each one. Please confirm or change the default before the design phase.

1. **Forneus has 7 letters.** The Nightmare brief says "names of 8 or more letters", and the Nightmare list contains Forneus (F-O-R-N-E-U-S, 7 letters). The names of the other seven entries have 8 to 12 letters. Default: keep the list as written and state the rule as "7 or more letters". Alternatives: drop Forneus (7 names left), or replace it with a name of 8 or more letters.
2. **Shared words in the bank.** `moon` is the primary answer of E6 and an alternative of M12. `heart` is the primary answer of E9 and an alternative of M20. `tomorrow` is the primary answer of M7 and an alternative of H12. E6 and M12 share the category night, and M7 and H12 share the category time, so the category rule never puts them in one game. E9 (body) and M20 (sound) can meet in a Novice game, where each judges the word `heart` only against its own riddle. Default: keep as written, judge per riddle. Alternative: forbid two riddles with a shared word in one game.
3. **Loudest sound.** `awaken` and `sealed-thud` tie at a peak of 0.19. Default: `awaken` for POSSESSED. Alternative: `sealed-thud`, which the seal break also uses.
4. **Reaction sound mapping.** The mapping in assumption 16 is a proposal. The brief names the reactions and no sounds.
5. **Wrong names and time.** A wrong name adds one strike and no 30 seconds, because the brief gives the 30-second penalty only to lost rounds. Default: as in the brief.
6. **Timer after the last screech.** The brief says "the player has 30 more seconds". Default: 30 seconds counted from the later of the end of the last screech and the last accepted answer, as in assumption 12.
7. **Demon number table.** The numbers in Appendix B follow the order of the Ars Goetia as printed in the Lesser Key of Solomon (Peterson 2001), and match the listing on the [Ars Goetia article](https://en.wikipedia.org/wiki/Ars_Goetia). The design phase checks them against a second source.
8. **Typo on swaps.** A swap of two neighbouring letters counts as two edits and does not match. Alternative: count a swap as one edit.

## Glossary

- **Spirit_Box_App**: The React web app in `apps/web`.
- **Core**: The `@screech/core` package.
- **Possession_Mode**: The new mode of the Spirit_Box_App that runs on the possessed device. It has a Start_Screen, a Table_Screen and an End_Screen, and it has its own `Screen` value `possession` in the Flow_Reducer.
- **Possessed_Device**: The device that runs the Possession_Mode. It is designed for a laptop and works on any device.
- **Player_Phone**: The player's phone. It runs the existing Listen_Screen, Reveal_Screen and Speak_Screen and needs no new mode.
- **Awaken_Screen**, **Speak_Screen**, **Listen_Screen**, **Reveal_Screen**, **Screeching_Screen**: The screens defined in the `spirit-box-app` spec.
- **Flow_Reducer**: The pure `flowReducer` in `apps/web/src/logic/flow.ts`.
- **Possession_Control**: The control labelled "Possession" on the Awaken_Screen and the Speak_Screen that opens the Start_Screen.
- **Start_Screen**: The first screen of the Possession_Mode. It shows the Level_Choice, the Site_QR, the volume note and the Start_Tap control.
- **Table_Screen**: The screen of the Possession_Mode that shows the game while it is played.
- **End_Screen**: The screen of the Possession_Mode that shows EXORCISED or POSSESSED.
- **Start_Tap**: The user's tap on the Start_Screen control that begins a game. It calls `unlockAudio` and opens the microphone inside the tap.
- **Level**: One of `novice`, `adept` or `nightmare`.
- **Level_Choice**: The control on the Start_Screen that selects the Level.
- **Level_Settings**: The table in Requirement 3 that holds the Tier_Pattern, Screech_Limit, Hint_Plan, Strike_Limit, Name_List and Fragment_Display of each Level.
- **Tier**: One of `easy`, `medium` or `hard`. The riddle ID prefix `E`, `M` or `H` names the Tier.
- **Tier_Pattern**: The three Tiers of a Level, in the order of the riddles.
- **Riddle**: One Riddle_Bank entry: an ID, a Category, a Primary_Answer, a list of Alternatives and a Riddle_Text.
- **Riddle_Bank**: The 60 riddles listed in Appendix A, held as a constant in `apps/web/src/logic`.
- **Riddle_Text**: The text the demon screeches.
- **Category**: The second field of a Riddle: `death`, `creatures`, `body`, `night`, `sound`, `time`, `objects` or `nature`.
- **Primary_Answer**: The first answer of a Riddle.
- **Alternatives**: The words after "also:" in a Riddle.
- **Riddle_Packet**: The `text` Packet that `encode()` builds from a Riddle_Text.
- **Answer_Matcher**: The pure function that judges a reply against a Riddle or against a Demon_Name.
- **Normalised_Form**: The result of the normalisation in assumption 1.
- **Candidate_Set**: The words defined in assumption 2.
- **Typo_Match**: A match under the typo rule of assumption 3.
- **Riddle_Picker**: The pure function that chooses the riddles of a game and the replacement after a lost round.
- **Seen_List**: The list of riddle IDs seen on this device, stored per Tier.
- **Demon_Name**: The name of the demon of one game, taken from the Name_List of the Level.
- **Name_List**: The eight Demon_Names of a Level, listed in Requirement 7.
- **Goetia_Number**: The number of a Demon_Name in the Ars Goetia, listed in Appendix B.
- **Name_Splitter**: The pure function that splits a Demon_Name into three Fragments.
- **Fragment**: One of the three consecutive parts of a Demon_Name.
- **Fragment_Order**: The permutation in assumption 7.
- **Hint_Builder**: The pure functions that build the first-letter hint and the pattern hint of a Primary_Answer.
- **Hint_Plan**: The part of the Level_Settings that says which hint appears after which wrong answer.
- **Seal**: One of three symbols on the Table_Screen. A correct answer breaks one Seal.
- **Strike**: One step of the Possession_Meter.
- **Possession_Meter**: The gauge on the Table_Screen that counts Strikes up to the Strike_Limit.
- **Strike_Limit**: The number of Strikes that fills the Possession_Meter. It is 3 in Novice and Adept and 2 in Nightmare.
- **Screech_Limit**: The largest number of times the demon screeches one Riddle: 5 in Novice, 4 in Adept and 3 in Nightmare.
- **Round**: The play of one Riddle, from its first screech to a correct answer or a loss.
- **Lost_Round**: A Round that ends after 3 wrong answers or with the Final_Wait elapsed.
- **Penalty**: 30 seconds added to the Game_Time for each Lost_Round.
- **Repeat_Interval**: 20 seconds.
- **Final_Wait**: 30 seconds.
- **Echo_Guard**: The period that lasts while the Possessed_Device screeches and for 500 ms after the screech ends.
- **Reaction_Sound**: A haunting sound played as a reaction: seal break, laugh or possession growth.
- **Decode_Pause**: The period, at most 2 seconds, in which the Possession_Mode ignores everything it decodes because a Reaction_Sound plays.
- **Possession_Game**: The pure reducer that holds the state of one game.
- **Game_Clock**: The monotonic millisecond clock that the Possession_Game reads.
- **Game_Time**: The Elapsed_Time plus the Penalties.
- **Elapsed_Time**: The Game_Clock time from the Start_Tap to the winning name.
- **Best_Time**: The lowest Game_Time of a won game of one Level on this device.
- **Site_QR**: The QR code of the Site_Address.
- **Site_Address**: `location.origin + location.pathname`.
- **Reply_Control**: The control labelled "Reply" on the Reveal_Screen of a text Packet.
- **Haunt_Player**: The existing module `apps/web/src/audio/haunt-player.ts`.
- **Quiet_State**: The state defined in `haunting-sounds` in which no sound plays.
- **Exorcise_Toggle**: The existing control that turns all motion off.
- **Reduced_Motion**: The state in which the `prefers-reduced-motion: reduce` media query matches or the Exorcise_Toggle is on.
- **Packet**: A byte sequence sent or received as a Screech transmission, at most `SIZE_CAP` (140) bytes.
- **Stored_Value**: A value of Possession in `localStorage`, under the keys of assumption 21.

## Requirements

### Requirement 1: Open the Possession mode

**User Story:** As a judge, I want to open Possession from the screens I already know, so that I can start the game without a new app.

#### Acceptance Criteria

1. THE Awaken_Screen SHALL show the Possession_Control, with a touch target of at least 44 px by 44 px, below the Ghost Hunt and Séance controls.
2. THE Speak_Screen SHALL show the Possession_Control, with a touch target of at least 44 px by 44 px, below the Ghost Hunt and Séance controls.
3. WHEN the user activates the Possession_Control on the Awaken_Screen or the Speak_Screen while the Spirit_Box_App neither listens nor transmits, THE Flow_Reducer SHALL open the Start_Screen and SHALL remember the screen it came from.
4. WHEN the user leaves the Possession_Mode from the Start_Screen, THE Flow_Reducer SHALL return to the screen it came from.
5. WHEN the user leaves the Possession_Mode during a game, THE Possession_Mode SHALL stop the running screech, stop the microphone capture, cancel every timer and discard the game without storing a Best_Time.
6. THE Possession_Control SHALL be disabled WHILE the Spirit_Box_App listens or transmits.

### Requirement 2: Start screen, level choice and Site QR

**User Story:** As a judge, I want to pick a level and see how my phone joins, so that I can begin quickly.

#### Acceptance Criteria

1. THE Start_Screen SHALL show a Level_Choice with exactly three options, Novice, Adept and Nightmare, each with a touch target of at least 44 px by 44 px.
2. WHEN the user selects a Level, THE Possession_Mode SHALL store the Level in the Stored_Value `screech.possession.level`.
3. WHEN the Start_Screen opens, THE Level_Choice SHALL select the stored Level, or Novice when the Stored_Value is missing or invalid.
4. THE Start_Screen SHALL show the Site_QR, drawn with the `qrcode` package and sized by `layoutQr`, with the caption "Open Screech on your phone".
5. IF the Site_Address host is `localhost`, `127.0.0.1` or `::1`, THEN THE Start_Screen SHALL show the note "This address works only on this device. Open the page through its public address to join with a phone."
6. IF the Site_QR cannot be drawn, THEN THE Start_Screen SHALL show the Site_Address as text and the sentence "The code could not be drawn. Type this address on your phone."
7. THE Start_Screen SHALL show the note "Turn the volume up. The phone must hear the demon." and a one-line description of the three Levels.
8. WHEN the user performs the Start_Tap, THE Possession_Mode SHALL, synchronously inside the tap handler, call `unlockAudio` and request the microphone with echo cancellation, noise suppression and auto gain control turned off, as the Awaken_Screen does.
9. IF `unlockAudio` does not leave the Audio_Context running, or the microphone is denied, blocked or unavailable, THEN THE Start_Screen SHALL stay open, SHALL show the same plain-words message that the Awaken_Screen shows for that cause and SHALL offer a retry tap.
10. WHEN the Audio_Context is running and the microphone capture has started, THE Possession_Mode SHALL start a game with the selected Level and open the Table_Screen.
11. THE Possession_Mode SHALL read the Audio_Context sample rate at run time and SHALL NOT hardcode a sample rate.

### Requirement 3: Level settings

**User Story:** As a judge, I want three levels of difficulty, so that I can show an easy and a hard game.

#### Acceptance Criteria

1. THE Possession_Game SHALL read the following Level_Settings from one constant table.

   | Level | Tier_Pattern | Screech_Limit | Hint_Plan | Strike_Limit | Name length | Fragment_Display |
   | --- | --- | --- | --- | --- | --- | --- |
   | novice | easy, easy, medium | 5 | first letter after the 1st wrong answer, pattern after the 2nd | 3 | 4 letters | positioned |
   | adept | easy, medium, hard | 4 | pattern after the 2nd wrong answer | 3 | 5 or 6 letters | in reveal order |
   | nightmare | medium, hard, hard | 3 | none | 2 | 7 or more letters (Open Point 1) | in reveal order |

2. THE Possession_Game SHALL show no hint WHILE the Hint_Plan of the Level has no hint for the current number of wrong answers.
3. THE Possession_Game SHALL show the Fragments at their real positions, with an underscore for each unrevealed Fragment, WHERE the Fragment_Display is positioned.
4. THE Possession_Game SHALL show the Fragments in the order they were revealed, with no position marks, WHERE the Fragment_Display is in reveal order.

### Requirement 4: Riddle bank

**User Story:** As a developer, I want the riddle bank to be a checked constant, so that every riddle is sendable and every answer is judgeable.

#### Acceptance Criteria

1. THE Riddle_Bank SHALL contain exactly the 60 riddles of Appendix A, with the IDs, Categories, Primary_Answers, Alternatives and Riddle_Texts exactly as written there and in the order written there.
2. THE Riddle_Bank SHALL contain exactly 25 easy riddles (IDs E1 to E25), exactly 20 medium riddles (IDs M1 to M20) and exactly 15 hard riddles (IDs H1 to H15).
3. THE Riddle_Bank SHALL contain no two riddles with the same ID and no two riddles with the same Primary_Answer.
4. THE Riddle_Bank SHALL contain only ASCII characters in every field.
5. FOR ALL riddles in the Riddle_Bank, THE Core `encode()` function SHALL build a `text` Packet from the Riddle_Text with a length of at most 70 bytes, and `decode()` of that Packet SHALL return the same Riddle_Text (round-trip property).
6. THE Riddle_Bank SHALL give every riddle a Category from the eight Categories of the Glossary.
7. THE Riddle_Bank SHALL contain, for each Tier, riddles of at least 6 different Categories.

### Requirement 5: Answer matcher

**User Story:** As a player, I want my answer judged fairly, so that small differences in how I type do not cost me a seal.

#### Acceptance Criteria

1. THE Answer_Matcher SHALL compute the Normalised_Form of a reply and of every candidate by the rules of assumption 1.
2. WHEN the Normalised_Form of a reply equals a member of the Candidate_Set of the Riddle, THE Answer_Matcher SHALL return a match.
3. WHEN the Normalised_Form of a reply is exactly one insertion, one deletion or one substitution away from a member of the Candidate_Set whose source word has 5 or more letters, THE Answer_Matcher SHALL return a Typo_Match.
4. IF the Normalised_Form of a reply is empty, THEN THE Answer_Matcher SHALL return no match, including for a reply of only white space, only punctuation or only an article.
5. IF the Normalised_Form of a reply is more than one edit away from every member of the Candidate_Set, THEN THE Answer_Matcher SHALL return no match.
6. FOR ALL replies, THE Answer_Matcher SHALL return the same result for the reply in any letter case and with any ASCII punctuation or white space inserted between or around its letters (invariant property).
7. FOR ALL riddles in the Riddle_Bank and for the Primary_Answer and every Alternative of each, THE Answer_Matcher SHALL return a match (round-trip property of the bank).
8. FOR ALL riddles and for every Primary_Answer plus `s` and plus `es`, THE Answer_Matcher SHALL return a match.
9. FOR ALL Candidate_Set members with 5 or more source letters and every single-letter edit of that member, THE Answer_Matcher SHALL return a match, and FOR ALL members with fewer than 5 source letters and every single-letter edit that is not itself a member, THE Answer_Matcher SHALL return no match.
10. THE Answer_Matcher SHALL apply the same rules to a Demon_Name, with the Candidate_Set built from the Demon_Name in place of the Primary_Answer, and with no Alternatives.
11. THE Answer_Matcher SHALL be a pure function that reads no clock, no storage and no random source.

### Requirement 6: Riddle picker and no repeats

**User Story:** As a returning player, I want new riddles each time, so that I do not see the same riddle twice.

#### Acceptance Criteria

1. WHEN a game starts, THE Riddle_Picker SHALL choose three riddles whose Tiers equal the Tier_Pattern of the Level, in that order.
2. THE Riddle_Picker SHALL choose the riddles of one game from three different Categories, and SHALL choose every later replacement from a Category that no riddle shown in that game has.
3. THE Riddle_Picker SHALL NOT choose a riddle whose ID is in the Seen_List of its Tier, UNLESS no riddle of that Tier is unseen and in an unused Category, as in assumption 11.
4. WHEN no riddle of a Tier is unseen and in an unused Category, THE Riddle_Picker SHALL return an empty Seen_List for that Tier together with its choice, so that the Tier restarts.
5. WHEN the demon screeches a riddle for the first time, THE Possession_Mode SHALL add its ID to the Stored_Value `screech.possession.seen.<tier>`.
6. WHEN a Round is lost, THE Riddle_Picker SHALL choose a replacement of the same Tier that is not the lost riddle, not a riddle shown earlier in the game, and in an unused Category.
7. FOR ALL Levels, all random sources and all Seen_Lists, THE Riddle_Picker SHALL return riddles with the Tier_Pattern of the Level, with pairwise different Categories and with pairwise different IDs (invariant property).
8. FOR ALL Seen_Lists that leave at least one unseen riddle in an unused Category for a Tier, THE Riddle_Picker SHALL return an unseen riddle for that Tier (property).
9. WHEN the Seen_List of a Tier is full, THE Riddle_Picker SHALL return riddles of that Tier and the Possession_Mode SHALL store the returned Seen_List, so that the sequence of games never stalls (property over repeated games on one store).
10. THE Riddle_Picker SHALL take its random source as a parameter, and WITH the same random source and the same Seen_List SHALL return the same riddles.

### Requirement 7: Demon names and fragments

**User Story:** As a player, I want a different demon each game, so that the final name is a surprise.

#### Acceptance Criteria

1. THE Possession_Game SHALL draw the Demon_Name from the Name_List of the Level, where the Name_Lists are:
   - Novice: Bael, Amon, Buer, Ipos, Bune, Gaap, Raum, Caim.
   - Adept: Marbas, Botis, Furfur, Stolas, Vepar, Zagan, Orias, Murmur.
   - Nightmare: Andromalius, Andrealphus, Decarabia, Dantalion, Marchosias, Naberius, Amdusias, Forneus.
2. WHEN a game starts, THE Possession_Game SHALL choose the Demon_Name at random from the Name_List, excluding the name stored in `screech.possession.demon.<level>`, and SHALL then store the chosen name there.
3. THE Name_Splitter SHALL split a Demon_Name of n letters into exactly three non-empty consecutive Fragments of length `floor(n / 3)` plus one for each of the first `n mod 3` Fragments, so that MARBAS gives MA, RB, AS and BAEL gives BA, E, L.
4. FOR ALL Demon_Names in the three Name_Lists, THE joined Fragments in order SHALL equal the Demon_Name, and no two Fragments SHALL differ in length by more than one letter, with the longer Fragments first (round-trip property).
5. WHEN a game starts, THE Possession_Game SHALL draw the Fragment_Order from the random source.
6. THE Possession_Game SHALL show the Demon_Name in capital letters on the End_Screen with the text "demon N of 72", where N is the Goetia_Number of Appendix B.
7. THE Name_Lists SHALL hold only ASCII letters, and each Name_List SHALL hold eight names.

### Requirement 8: Hints

**User Story:** As a novice, I want help after a wrong answer, so that I can still solve the riddle.

#### Acceptance Criteria

1. THE Hint_Builder SHALL build the first-letter hint of a Primary_Answer as its first letter in capitals.
2. THE Hint_Builder SHALL build the pattern hint of a Primary_Answer with one token per letter, separated by single spaces, in which the first and last tokens are the first and last letters in capitals and every other token is an underscore, so that `candle` gives `C _ _ _ _ E`.
3. FOR ALL riddles in the Riddle_Bank, THE pattern hint SHALL have the same number of tokens as the Primary_Answer has letters, and THE first-letter hint SHALL equal the first letter of the Primary_Answer in capitals (property).
4. WHEN a wrong answer arrives, THE Possession_Game SHALL select the hint that the Hint_Plan of the Level assigns to the new number of wrong answers, and THE Table_Screen SHALL show that hint in place of the earlier hint.
5. WHEN a new Round starts, THE Possession_Game SHALL clear the hint.

### Requirement 9: Game state machine

**User Story:** As a developer, I want the game rules in one pure reducer, so that every rule has a property test.

#### Acceptance Criteria

1. THE Possession_Game SHALL be a pure reducer in `apps/web/src/logic` with no React code, no audio code, no storage access and no clock reads. Every event SHALL carry the Game_Clock time.
2. THE Possession_Game SHALL hold at most 3 broken Seals.
3. THE Possession_Game SHALL hold a number of Strikes that never exceeds the Strike_Limit of the Level.
4. THE Possession_Game SHALL count the screeches of one Riddle and SHALL NOT start a screech of that Riddle when the count equals the Screech_Limit.
5. WHEN a correct answer arrives for the current riddle, THE Possession_Game SHALL break one Seal, reveal one Fragment according to the Fragment_Order and start the next Round, or start the name phase after the third Seal.
6. WHEN a wrong answer arrives and the Round then has fewer than 3 wrong answers, THE Possession_Game SHALL keep the riddle and select the hint.
7. WHEN the third wrong answer of a Round arrives, THE Possession_Game SHALL lose the Round.
8. WHEN the Final_Wait elapses after the last allowed screech without an accepted answer, THE Possession_Game SHALL lose the Round.
9. WHEN a Round is lost, THE Possession_Game SHALL add one Strike, add one Penalty to the Game_Time and, unless the Possession_Meter is full, start a new Round with a replacement riddle.
10. WHEN the name phase is active and a correct Demon_Name arrives, THE Possession_Game SHALL end the game as won and fix the Game_Time.
11. WHEN the name phase is active and a wrong name arrives, THE Possession_Game SHALL add one Strike and add no Penalty.
12. WHEN the Strikes equal the Strike_Limit, THE Possession_Game SHALL end the game as lost (POSSESSED) at once, in any phase.
13. THE Possession_Game SHALL end the game as won only after three broken Seals and a correct Demon_Name.
14. THE Possession_Game SHALL end the game as lost only when the Strikes equal the Strike_Limit.
15. WHEN the game has ended, THE Possession_Game SHALL ignore every further event.
16. THE Possession_Game SHALL compute the final Game_Time as the Elapsed_Time plus 30 000 ms for each Lost_Round.
17. FOR ALL event sequences, THE Possession_Game SHALL satisfy criteria 2, 3, 4, 13, 14 and 16 (property over generated event sequences, Levels and seeded random sources).
18. FOR ALL event sequences, THE Possession_Game SHALL end in exactly one of won, lost or running, and WHEN it has ended it SHALL give the same state for any further events (idempotence property).

### Requirement 10: Round flow and listening

**User Story:** As a player, I want the demon to screech the riddle and then listen, so that the game follows the rhythm of a conversation.

#### Acceptance Criteria

1. WHEN a Round starts, THE Possession_Mode SHALL screech the Riddle_Packet of the current riddle through the existing transmit path with the Transmit_Volume, and SHALL then listen.
2. WHILE the Possessed_Device screeches, THE Possession_Mode SHALL show the line "IT SPEAKS".
3. WHILE the Possessed_Device listens, THE Possession_Mode SHALL show the line "IT LISTENS".
4. WHILE the Echo_Guard lasts, THE Possession_Mode SHALL ignore every Packet it decodes.
5. WHEN the Possession_Mode decodes a Packet whose bytes equal the bytes of the most recent Riddle_Packet, name Packet or other screeched Packet, THE Possession_Mode SHALL ignore the Packet, at any time.
6. WHILE a Decode_Pause lasts, THE Possession_Mode SHALL ignore every Packet it decodes.
7. WHEN the Possession_Mode decodes a `text` Packet outside the Echo_Guard and the Decode_Pause, THE Possession_Mode SHALL treat the text as an answer and give it to the Answer_Matcher.
8. IF the Possession_Mode decodes a Packet of a type other than `text` outside the Echo_Guard and the Decode_Pause, THEN THE Table_Screen SHALL show the note "The demon only hears words." and the Possession_Game SHALL receive no answer.
9. IF a decoded Packet fails `decode()` or is multipart, THEN THE Possession_Mode SHALL ignore the Packet without a note.
10. THE Possession_Mode SHALL pass an identical decoded Packet to the Possession_Game once per 5 seconds at most, with the dedupe of `apps/web/src/logic/dedupe.ts`.
11. THE Possession_Mode SHALL keep the microphone open for the whole game and SHALL close it WHEN the game ends or the user leaves.
12. THE Possession_Mode SHALL measure the Echo_Guard from the start of the screech playback to 500 ms after its end event, and SHALL take both from the Game_Clock.

### Requirement 11: Repeat and timeout

**User Story:** As a player, I want time to move between my phone screens, so that I can hear the riddle again if I miss it.

#### Acceptance Criteria

1. WHEN 20 seconds (the Repeat_Interval) pass after the later of the end of the last screech and the last accepted answer, with the Round open and the Screech_Limit not reached, THE Possession_Mode SHALL screech the same Riddle_Packet again.
2. WHILE the Round is open and the next screech is pending, THE Table_Screen SHALL show a countdown, in whole seconds, to the next screech.
3. WHEN the last allowed screech of a Riddle has ended, THE Possession_Mode SHALL start the Final_Wait of 30 seconds from the later of the end of that screech and the last accepted answer.
4. WHILE the Final_Wait runs, THE Table_Screen SHALL show a countdown, in whole seconds, to the end of the Round.
5. WHEN an accepted answer arrives, THE Possession_Mode SHALL restart the Repeat_Interval and the Final_Wait from the arrival time.
6. WHEN the Final_Wait elapses with no accepted answer, THE Possession_Game SHALL lose the Round.
7. THE Possession_Mode SHALL repeat the name Packet in the name phase by the rule of assumption 13.

### Requirement 12: Answers, seals and lost rounds

**User Story:** As a player, I want clear feedback on every answer, so that I always know where I stand.

#### Acceptance Criteria

1. WHEN a correct answer arrives, THE Table_Screen SHALL show one broken Seal and the revealed Fragment, SHALL play the seal-break Reaction_Sound, and WHEN that sound ends SHALL start the next Round.
2. WHEN a wrong answer arrives, THE Table_Screen SHALL show the line "WRONG. IT LAUGHS." and the hint of the Level, and SHALL play the laugh Reaction_Sound.
3. WHEN a Round is lost, THE Table_Screen SHALL show the answer in the form "IT WAS CANDLE." with the Primary_Answer in capitals, SHALL show the new Strike on the Possession_Meter, SHALL play the possession-growth Reaction_Sound and SHALL show the Penalty in plain words ("30 seconds added").
4. WHEN the replacement riddle of a lost Round starts, THE Table_Screen SHALL show the Round line "Riddle N of 3" with the same N as the lost Round.
5. THE Table_Screen SHALL show the Round line "Riddle N of 3" for N from 1 to 3, the three Seals, the Possession_Meter and the Fragments.
6. THE Table_Screen SHALL NOT show the Riddle_Text of any riddle at any time, and SHALL show a Primary_Answer only after a Lost_Round.
7. THE Table_Screen SHALL show the Possession_Meter with the Strike_Limit as its length and with the Strikes as filled steps, and SHALL give the same information as text, for example "Possession 1 of 3".

### Requirement 13: Name phase

**User Story:** As a player, I want a final test of the demon's name, so that the game ends with a clear win.

#### Acceptance Criteria

1. WHEN the third Seal breaks, THE Possession_Mode SHALL, after the seal-break Reaction_Sound ends, screech a `text` Packet with the text "SPEAK MY NAME".
2. WHILE the name phase is active, THE Table_Screen SHALL show the line "Speak my name" and all three Fragments by the Fragment_Display of the Level.
3. WHEN a decoded answer matches the Demon_Name under the Answer_Matcher, THE Possession_Game SHALL end the game as won.
4. WHEN a decoded answer does not match the Demon_Name, THE Table_Screen SHALL show the line "WRONG. IT LAUGHS.", SHALL add one Strike and SHALL play the possession-growth Reaction_Sound.
5. THE Possession_Mode SHALL use the Echo_Guard, the self-echo rule, the Decode_Pause and the dedupe of Requirement 10 in the name phase.

### Requirement 14: Reaction sounds and Quiet_State

**User Story:** As a player, I want the room to react, so that the game feels alive, without the reactions corrupting the transmissions.

#### Acceptance Criteria

1. THE Possession_Mode SHALL play the Reaction_Sounds with the Haunt_Player and the existing Sound_Names `sealed-thud` (seal break), `broken-crackle` (laugh) and `whisper` (possession growth).
2. WHEN a Reaction_Sound starts, THE Possession_Mode SHALL begin a Decode_Pause that ends when the sound ends or after 2 seconds, whichever comes first.
3. WHILE a Decode_Pause lasts, THE Possession_Mode SHALL give the Haunt_Player a Quiet_State of false, as in assumption 18.
4. WHILE the Possession_Mode is not in a Decode_Pause and has the microphone open or screeches, THE Possession_Mode SHALL give the Haunt_Player a Quiet_State of true.
5. THE Possession_Mode SHALL start no screech WHILE a Reaction_Sound plays.
6. WHERE the user has turned the Sound_Toggle off or the Audio_Context is not running, THE Possession_Mode SHALL skip the Reaction_Sound and SHALL NOT start a Decode_Pause.
7. WHERE the Possession_Mode needs a sound that no Sound_Name provides, THE new Sound_Generator SHALL pass every property of the `haunting-sounds` spec for its Out_Of_Band_Ratio, Phone_Band_Share, peak level, attack and duration.

### Requirement 15: End screens

**User Story:** As a judge, I want a clear ending, so that I see the result and my time.

#### Acceptance Criteria

1. WHEN the game ends as won, THE End_Screen SHALL show EXORCISED, the Demon_Name, the text "demon N of 72", the Game_Time as `m:ss`, the Penalty total in plain words when it is more than zero, and the Best_Time of the Level.
2. WHEN the game ends as lost, THE End_Screen SHALL show POSSESSED, the Demon_Name, the text "demon N of 72" and the Best_Time of the Level when one exists.
3. WHEN the game ends as won with a Game_Time lower than the stored Best_Time, or with no stored Best_Time, THE Possession_Mode SHALL store the Game_Time in `screech.possession.best.<level>` and THE End_Screen SHALL show "New best".
4. WHEN the game ends as won with a Game_Time equal to or higher than the stored Best_Time, THE Possession_Mode SHALL keep the stored Best_Time.
5. WHEN the game ends as lost, THE Possession_Mode SHALL store no Best_Time.
6. THE End_Screen SHALL offer a control "Play again" that opens the Start_Screen with the same Level selected, and a control that leaves the Possession_Mode.
7. WHEN the game ends, THE Possession_Mode SHALL stop the screech and the microphone capture before it shows the End_Screen.
8. WHEN the game ends as lost, THE Possession_Mode SHALL play the loudest existing sound (assumption 17) and THE End_Screen SHALL show a screen glitch.
9. WHEN the game ends as won, THE End_Screen SHALL show the screen calming to a steady green.
10. WHILE Reduced_Motion is active, THE End_Screen SHALL show no glitch and no calming animation, and SHALL show the result as static text in the final colours.

### Requirement 16: Storage

**User Story:** As a returning player, I want the game to remember my level, my seen riddles and my best times, so that the game feels fresh each time.

#### Acceptance Criteria

1. THE Possession_Mode SHALL keep the Level, the Seen_Lists, the last Demon_Names and the Best_Times only in `localStorage`, under the keys of assumption 21.
2. THE Possession_Mode SHALL parse each Stored_Value with a pure function that returns the default for a missing, unreadable or invalid value.
3. FOR ALL strings, THE Stored_Value parsers SHALL return a value of the right type and SHALL NOT throw (error-condition property).
4. FOR ALL valid Stored_Values, serialising and then parsing SHALL return the original value (round-trip property).
5. IF reading or writing `localStorage` throws, THEN THE Possession_Mode SHALL continue the game with in-memory values and SHALL show no error.
6. THE Possession_Mode SHALL ignore IDs in a stored Seen_List that are not in the Riddle_Bank of that Tier.

### Requirement 17: Reply control on the phone

**User Story:** As a player, I want to answer from the riddle screen, so that I do not hunt for the Speak screen.

#### Acceptance Criteria

1. WHERE the Reveal_Screen shows a decoded Packet of type `text`, THE Reveal_Screen SHALL show the Reply_Control, labelled "Reply", with a touch target of at least 44 px by 44 px, above the "Back to Listen" and "Back to Speak" controls.
2. WHEN the user activates the Reply_Control, THE Flow_Reducer SHALL open the Speak_Screen, SHALL stop listening, SHALL clear the received Packet, and THE Speak draft SHALL select the text Tarot_Card with an empty text field.
3. WHEN the Speak_Screen opens through the Reply_Control, THE Speak_Screen SHALL keep the draft of the other Tarot_Cards unchanged.
4. THE Reveal_Screen SHALL NOT show the Reply_Control for a Packet of type `url`, `wifi`, `contact`, `checkin` or `hunt-clue`.
5. THE Reply_Control SHALL leave every other behaviour of the Reveal_Screen unchanged, including the Ouija_Spelling, the Skip control and the two Back controls.

### Requirement 18: Theme, motion and accessibility

**User Story:** As a judge, I want the game to look like the rest of Screech, so that the spooky effects show real state.

#### Acceptance Criteria

1. THE Possession_Mode SHALL use the colours, fonts and layout rules of the ui-theme steering: VT323 for UI text, Special Elite for ghost-written lines, Creepster for titles only, and bone white for body text.
2. THE Possession_Mode SHALL use blood red only for the Possession_Meter, the laugh line and the word POSSESSED.
3. THE Possession_Mode SHALL use phosphor green for the Seals, the Fragments, the EXORCISED result and the primary controls.
4. THE Possession_Mode SHALL render every text with a contrast ratio of at least 4.5:1 against its background and every control with a touch target of at least 44 px by 44 px.
5. WHILE Reduced_Motion is active, THE Possession_Mode SHALL show no flicker, glitch, shake or animated meter growth and SHALL show every state as static text and static graphics.
6. THE Possession_Mode SHALL flash no element more than 3 times per second.
7. THE Table_Screen SHALL announce each line change ("IT SPEAKS", "IT LISTENS", the Round line, "WRONG. IT LAUGHS.", "IT WAS CANDLE.") to assistive technology through a polite live region.
8. THE Possession_Mode SHALL give every error a message in plain words that says what happened.
9. THE Possession_Mode SHALL show the Exorcise_Toggle on the Start_Screen and the Table_Screen.
10. THE Possession_Mode SHALL work with a viewport from 390 px wide in portrait to a laptop width, and SHALL use no emoji, no gradient wash and no flashlight-cursor effect.

### Requirement 19: Offline use and scope

**User Story:** As a judge, I want the game to work without a connection, so that the demo does not depend on the venue's network.

#### Acceptance Criteria

1. THE Possession_Mode SHALL make no network request after the page has loaded.
2. THE Possession_Mode SHALL send and receive only `text` Packets and SHALL use no sealed Packet.
3. THE Possession_Mode SHALL add no audio file to the build, and the existing `check-no-audio` script SHALL still pass.
4. THE Possession_Mode SHALL include no leaderboard and no multiplayer.

### Requirement 20: Test coverage of the pure logic

**User Story:** As a developer, I want every pure rule covered by property tests, so that the game logic is correct without playing it.

#### Acceptance Criteria

1. THE test suite SHALL contain a fast-check property test, with at least 100 generated cases, for each of: bank integrity (Requirement 4), the Answer_Matcher (Requirement 5), the Riddle_Picker (Requirement 6), the Name_Splitter (Requirement 7), the Hint_Builder (Requirement 8), the Possession_Game (Requirement 9) and the Stored_Value parsers (Requirement 16).
2. THE test suite SHALL contain a unit test with fixed examples for each of the same modules, including the examples MARBAS to MA, RB, AS, BAEL to BA, E, L and `candle` to `C _ _ _ _ E`.
3. THE test suite SHALL contain a unit test for the Reply_Control (Requirement 17) and a unit test of the Flow_Reducer for the new events.
4. THE test suite SHALL contain no skipped test and no optional test, and every test task in the task list SHALL be required.
5. THE pure-logic modules of the Possession_Mode SHALL import no React, no Web Audio API and no `localStorage` directly, and a test SHALL check this.
6. IF a property test fails, THEN THE test run SHALL report the seed and the shrunk counterexample.

## Appendix A: Riddle Bank

Format: `ID | Category | Primary_Answer (also: Alternatives) | Riddle_Text`. The entries are exactly as given in the brief. The Riddle_Bank constant, its order and its tests use this list.

```text
E1 | death | candle (also: candles) | I grow shorter the longer I live. Your breath can kill me.
E2 | creatures | witch (also: witches) | A pointed hat, a broom and a black cat. Who am I?
E3 | death | grave (also: tomb) | Dig me deep and fill me with the dead.
E4 | body | skeleton (also: bones, bone) | I hold up your flesh and stay when it is gone.
E5 | night | shadow (also: shadows) | I follow you in the light and vanish in the dark.
E6 | night | moon (also: full moon) | I rise at night and paint the graves silver.
E7 | night | darkness (also: dark) | The more of me there is, the less you see.
E8 | night | fog (also: mist) | A grey cloud that lies on the ground and hides the path.
E9 | body | heart (also: heartbeat) | I beat in your chest until the day you die.
E10 | body | blood | I am red, I run inside you, and vampires drink me.
E11 | body | skull | The bony head left behind when the face is gone.
E12 | body | lungs (also: lung) | Two bags in your chest that fill with air.
E13 | sound | echo (also: echoes) | I answer every scream, yet I have no mouth.
E14 | sound | silence | Say a single word and I am broken.
E15 | sound | whisper (also: whispers) | A sound so soft that only the nearest ear hears me.
E16 | time | clock | I have a face and two hands, and I count your hours.
E17 | time | midnight | Twelve strikes, the darkest hour, when one day dies.
E18 | creatures | bat (also: bats) | I hang upside down by day and fly blind at night.
E19 | creatures | spider (also: spiders) | Eight legs. I weave a trap and wait for flies.
E20 | creatures | crow (also: raven) | A black bird that croaks over the battlefield.
E21 | creatures | wolf (also: werewolf) | I howl at the full moon from the forest.
E22 | creatures | moth (also: moths) | I am drawn to the flame and die in it.
E23 | objects | mirror | I show your face, but I have none of my own.
E24 | objects | key (also: keys) | Turn me in the lock and the crypt is open.
E25 | objects | door (also: gate) | I creak open on rusty hinges to let the dead walk in.
M1 | death | coffin (also: casket) | The buyer never uses me. The user never sees me.
M2 | body | footsteps (also: footstep, steps, footprints) | The more you take, the more you leave behind.
M3 | nature | cloud (also: clouds, storm, raincloud) | I fly without wings, cry without eyes and darken the sky.
M4 | sound | secret (also: secrets) | Share me and I am gone. Keep me and I live.
M5 | objects | bottle (also: vial, flask) | I have a neck but no head, and I hold the poison.
M6 | nature | fire (also: flame, flames) | Feed me and I live. Give me water and I die.
M7 | time | tomorrow | I am always coming, but I never arrive.
M8 | death | nothing | The poor have me, the rich need me, and if you eat me you die.
M9 | objects | reflection (also: reflections) | I can be seen in water, but I never get wet.
M10 | time | man (also: human, person, people) | Four legs at dawn, two at noon, three at dusk. What am I?
M11 | nature | river (also: stream) | I run but never walk. I have a mouth but never talk.
M12 | night | stars (also: star, moon) | I come out at night without being called and hide by day.
M13 | death | ghost (also: spirit, phantom, spectre, specter) | I wear a white sheet, I have no feet, and I walk through walls.
M14 | objects | jackolantern (also: jack o lantern, pumpkin, lantern) | I am carved from a pumpkin and grin with a candle inside.
M15 | objects | comb | I have teeth but never bite, and I part the dead's hair.
M16 | sound | screech (also: screeching) | I carry secrets through the air with a scream.
M17 | objects | sponge | I am full of holes, yet I still hold water.
M18 | objects | map | I have cities but no houses, and forests but no trees.
M19 | body | breath (also: breathing) | Lighter than a feather, yet no one can hold me for long.
M20 | sound | promise (also: vow, oath, heart) | I can be broken without being touched or seen.
H1 | death | hole (also: holes) | Put me in a coffin and it gets lighter.
H2 | death | coin (also: coins, penny) | A head and a tail but no body. Two pay the ferryman.
H3 | objects | stamp (also: postage stamp) | I travel the world while staying in a corner.
H4 | objects | lead (also: pencil, graphite) | Taken from a mine, shut in a wooden case, used by nearly all.
H5 | death | needle | I have one eye but cannot see, and I sew the burial shroud.
H6 | nature | egg (also: eggs) | No door, no window, white walls all round, and gold inside.
H7 | body | nails (also: fingernails, nail, claws) | Grown or bought, painted or bare. A witch's are long and black.
H8 | objects | book (also: diary, journal) | I have a spine but no bones, and I keep your story after you die.
H9 | sound | name (also: your name) | It is yours, yet others use it far more than you do.
H10 | body | neither (also: same, equal, both, none) | Which is heavier, a ton of bones or a ton of feathers?
H11 | nature | mushroom (also: toadstool, fungus, fungi) | I wear a cap but have no head, and I grow in the damp dark.
H12 | time | future (also: tomorrow) | I am always in front of you, but you can never see me.
H13 | nature | charcoal (also: coal) | Black when bought, red when used, grey when thrown away.
H14 | death | bandage (also: bandages, linen, wrappings) | I bind the mummy from head to foot, white and long.
H15 | death | cemetery (also: graveyard, churchyard) | Where every road ends and every name is carved in stone.
```

Checks made while writing this document (to be repeated by the Requirement 4 tests): 25 + 20 + 15 = 60 entries; all Primary_Answers are unique; every Riddle_Text is ASCII; the longest Riddle_Packet is 68 bytes (H8, 65 bytes of text plus 3 bytes of overhead); the three shared words are `moon`, `heart` and `tomorrow` (Open Point 2). Categories per Tier: easy has 7 (death, creatures, body, night, sound, time, objects), medium has 7 (death, body, nature, sound, objects, time, night), hard has 6 (death, objects, nature, body, sound, time).

## Appendix B: Goetia Numbers

The number of each Demon_Name in the Ars Goetia, for the End_Screen text "demon N of 72".

| Level | Demon_Name | Goetia_Number |
| --- | --- | --- |
| novice | Bael | 1 |
| novice | Amon | 7 |
| novice | Buer | 10 |
| novice | Ipos | 22 |
| novice | Bune | 26 |
| novice | Gaap | 33 |
| novice | Raum | 40 |
| novice | Caim | 53 |
| adept | Marbas | 5 |
| adept | Botis | 17 |
| adept | Furfur | 34 |
| adept | Stolas | 36 |
| adept | Vepar | 42 |
| adept | Zagan | 61 |
| adept | Orias | 59 |
| adept | Murmur | 54 |
| nightmare | Andromalius | 72 |
| nightmare | Andrealphus | 65 |
| nightmare | Decarabia | 69 |
| nightmare | Dantalion | 71 |
| nightmare | Marchosias | 35 |
| nightmare | Naberius | 24 |
| nightmare | Amdusias | 67 |
| nightmare | Forneus | 30 |

## Notes for the Later Phases

- **Design.** Name the new modules in `apps/web/src/logic` (for example `possession-bank`, `possession-match`, `possession-pick`, `possession-names`, `possession-hints`, `possession-game`, `possession-storage`), the new screens and the new hook, and add the `possession` Screen and its events (open, close, reply) to the Flow_Reducer. Design the Quiet_State exception of assumption 18 in `haunt-rules.ts` and `quietState`.
- **Tasks.** Every test task is required, and the task list has no optional (`*`) tasks. In the dependency waves, a task never shares a wave with a task whose code it imports or tests. A test task therefore sits in a later wave than the task that writes the module it tests.
