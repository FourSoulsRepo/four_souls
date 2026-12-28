# Screenshots

`mise run screenshots` captures every screen into `.cache/screenshots/screen-*.png`. Use it to check UI changes during development.

`LOCALE=qps mise run screenshots` takes them in the test language (ADR 021) into `.cache/screenshots/qps/`; other codes work the same way. The variable is `LOCALE`, not `LANG`, which the shell sets.

`LOCALE=xx mise run screenshots` with a file `frontend/src/locales/xx.json` shows that file's lines on every screen, English where a line is missing; a translator checks them by eye ([Client](Client#translation-checks)). The tests read the same file, so they still find each text. Card names follow card_db's `text.xx.name`: `LOCALE=ru` has a partial interface file (12.12): Russian main menu, settings and host setup, English elsewhere, Russian card names everywhere. `TEXT_CARDS=1` leaves out the private images, so every card shows as text, as in a public clone: `LOCALE=ru TEXT_CARDS=1 mise run screenshots` shows the Russian card texts (29.10).

The folder is git-ignored: the UI changes often, so `.cache/screenshots/` is for checks while you work.

The pictures on the wiki pages are copies in `docs/wiki/images/`, with the same file names as below; the server pages' two (`screen-games.png`, `screen-online-status.png`) are in `pkg/server/docs/wiki/images/`. They show the game with its card images, so they come from a checkout that has the private card images (`pkg/card_db/images`). The source card images are never committed: only these screenshots are. When a screen changes, take it again and copy the file over.

Screenshots are taken by the Playwright UI tests in `e2e/` (see [Frontend tests](Frontend-tests)): `mise run screenshots` runs `mise run e2e` with `SCREENSHOTS=1`, and each test calls `shot(page, name)` where a screen is worth a picture. `shot(page, name, ms)` first waits, so a motion reaches the moment the picture shows; without `SCREENSHOTS` it neither waits nor saves (37.11). Never put a `waitForTimeout` before a shot.

1. Vite serves the e2e build of the frontend with `?fake` (ADR 044).
2. That flag loads `frontend/src/fakeBridge.ts`, which installs fake Wails bindings, so no Go process or real window is needed. Only the dev server and the e2e build have the fixture; release builds never contain it.
3. Playwright (headless Chromium, 1024×768 like the app window) opens the page.

Playwright lives in `e2e/`, not in `frontend/`, so normal frontend installs and release builds never download Chromium.

The fixture copies the fan-game notice. `pkg/server/legal` has a test that fails when the two drift apart.

| Screen | File |
|--------|------|
| Splash with the fan-game notice | `screen-splash.png` |
| Main menu with versions | `screen-menu.png` |
| Main menu, Play group open | `screen-menu-play.png` |
| LAN screen with a typed address | `screen-lan.png` |
| LAN screen: rejoin a game in progress | `screen-lan-rejoin.png` |
| Online screen with Recent | `screen-online.png` |
| Main menu offering Rejoin | `screen-menu-rejoin.png` |
| Online screen: Recent servers up and down | `screen-online-status.png` |
| Settings | `screen-settings.png` |
| Host a game, detailed setup | `screen-host.png` |
| Game list on a server | `screen-games.png` |
| Table before the game | `screen-table.png` |
| Card gallery: image and blank cards (dev only) | `screen-cards.png` |
| Zoomed card | `screen-card-zoom.png` |
| Game table, 2 players, 1280×720 | `screen-table-2p.png` |
| Game table, 4 players, 1280×720 | `screen-table-4p.png` |
| Dice roll effect | `screen-effect-dice.png` |
| Your turn: playable cards highlighted | `screen-actions.png` |
| A card's action menu (touch) | `screen-action-menu.png` |
| The stack, seen by a player who may respond | `screen-stack.png` |
| History, turn badge, what is left this turn | `screen-history.png` |
| First start: choose a nickname | `screen-welcome.png` |
| Paused: waiting for a player who left | `screen-paused.png` |
| Connection lost, with Reconnect | `screen-connection-lost.png` |
| Game over: the winner and the record | `screen-game-over.png` |
| A saved game's table: who is back | `screen-saved-game.png` |
| History strip with attack and loot badges | `screen-history-strip.png` |
| History strip: hovering an icon shows its card | `screen-history-strip-hover.png` |
| Ability dialog: a card with several abilities | `screen-ability-dialog.png` |
| Own turn: buys and attacks left on their icons | `screen-turn-left.png` |
| History strip: damage a player takes names its card | `screen-history-strip-taken-damage.png` |
| Damage shots on their way to their targets | `screen-damage-shots.png` |
| Damage bursts on every target at once | `screen-damage-bursts.png` |
| Hurt health in red | `screen-damage-red-hp.png` |
| A skull on a dying monster | `screen-death-skull.png` |
| Playable hand cards glow green | `screen-hand-glow.png` |
| A hovered hand card rises large | `screen-hand-hover.png` |
| A monster's zoom right beside it | `screen-monster-hover.png` |
| Keyword tips beside a zoomed card | `screen-zoom-tips.png` |
| Prompt banner: your turn | `screen-prompt-your-turn.png` |
| Prompt banner: waiting for another player | `screen-prompt-waiting.png` |
| Prompt banners: respond, choose, discard, order, throw | `screen-prompt-*.png` |
| Picking a target: answers glow, the rest dims | `screen-prompt-pick.png` |
| Own aim: the banner names the card | `screen-prompt-aim.png` |
| Board glows: your move; hourglass on the asked seat | `screen-priority-mine.png`, `screen-priority-respond.png` |
| No glow while waiting; hourglass on the other seat | `screen-priority-waiting.png`, `screen-priority-respond-waiting.png` |
| An unusable card's zoom says why | `screen-zoom-why.png` |
| A click on an unusable card says why | `screen-why-click.png` |
| A choice: big cards over the dimmed board | `screen-choice-big.png` |
| A choice hidden to view the board | `screen-choice-view-board.png` |
| First-player roll: waiting for the first throw | `screen-first-roll-waiting.png` |
| First-player roll: one die thrown | `screen-first-roll-one-die.png` |
| First-player roll: a tie rolls again | `screen-first-roll-tie.png` |
| First-player roll: who goes first | `screen-first-roll-winner.png` |
| First-player roll in the history | `screen-first-roll-history.png` |
| A lasting item: a green ATK, its sum in the zoom | `screen-stats-lasting.png` |
| An effect of this turn: an icon on the character | `screen-stats-temporary.png` |
| A character's zoom with its ATK sum | `screen-stats-sum.png` |
| Hovering an effect icon zooms its card | `screen-stats-icon.png` |
| A monster's raised dice and its sum | `screen-stats-monster.png` |
| A next-roll boost: an icon with a small die | `screen-stats-next-roll.png` |
| An aimed attack: what the roll needs | `screen-stats-odds.png` |
| A thrown roll names its changes | `screen-stats-roll.png` |
| Godmode: the Undo button under the History title | `screen-rollback-undo.png` |
| The author rolled back: undone rows greyed, the rollback row | `screen-rollback-undone.png` |
| Another player rolled back | `screen-rollback-other.png` |
| Host a game: the rollback mode with its hint | `screen-host-rollback.png` |
| Soft: a voter sees the rollback vote | `screen-rollback-vote.png` |
| Soft: the player who opened the vote | `screen-rollback-vote-opener.png` |
| Soft: the author asked; their status | `screen-rollback-ask-status.png` |
| Soft: the author's button reads "Ask to undo" | `screen-rollback-ask.png` |
| Soft: Undo greyed after a roll; the note says why | `screen-rollback-undo-greyed.png` |
| End turn glows green: nothing left to do | `screen-end-turn-idle.png` |
| Host a game: the Krampus challenge at Hard | `screen-host-challenge.png` |
| The challenge table: boss, rule card, timer, presents | `screen-challenge-table.png` |
| Game over: a challenge lost, and why | `screen-challenge-lost.png` |
| Controls tutorial: the play step, A Dime!! and the board lit | `screen-tutorial-play.png` |

When a screen is added, call `shot` in its test and add a row here.
