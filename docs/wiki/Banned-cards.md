# Banned cards

Cards that no game deals, for every host and every game. This page is the list of record; keep it in step with the code.

## Banned in every game

| Card | Ref | Why | Bug | Since |
|------|-----|-----|-----|-------|

No card is banned in every game now. Magic Marker was, from 2026-10-28 (19.96); step 32 brought it back once it could change every printed number (ADR 046).

## Where the list lives

* `alwaysBanned` in `ratios.go` of the [engine repo](https://github.com/FourSoulsRepo/rules_engine): the cards no deck gets.
* `inDecks` checks it with the host bans, so both deck paths skip the card.
* A banned card gets a test that no game deals it, any seed; remove that test with the ban. `TestMagicMarkerIsDealt` in `cmd/cardgen/deal_test.go` checks Magic Marker is dealt again.

## Host bans (GS-13)

* A host can also leave cards out of one game. Those bans are per game and are not listed here.
* A banned character is never dealt. A starting item cannot be banned; ban its character instead.

## Lifting a ban

1. Fix the card and its bug item in `docs/roadmap/19-bugs.md`.
2. Remove the card from `alwaysBanned`.
3. Remove its row above.
4. Remove or update the card's left-out test.
5. Run `mise run test` and `mise run lint`.
