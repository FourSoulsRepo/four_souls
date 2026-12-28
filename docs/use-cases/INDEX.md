# Use cases

| ID | Name | Module | Status | File |
|----|------|--------|--------|------|
| UC-01 | Start the app with the fan-game notice | `pkg/server/legal`, `frontend` | Implemented | [app/uc-01-start-app-with-notice.md](app/uc-01-start-app-with-notice.md) |
| UC-02 | Start the dedicated server | `pkg/server/cmd/server` | In progress | [server/uc-02-start-dedicated-server.md](server/uc-02-start-dedicated-server.md) |
| UC-03 | Host a game | `pkg/server`, `bindings/host` | In progress | [server/uc-03-host-a-game.md](server/uc-03-host-a-game.md) |
| UC-04 | Join a game | `pkg/server` | In progress | [server/uc-04-join-a-game.md](server/uc-04-join-a-game.md) |
| UC-05 | Detailed match setup | `pkg/server` | In progress | [server/uc-05-detailed-match-setup.md](server/uc-05-detailed-match-setup.md) |
| UC-06 | Respond without stalls | `pkg/server` | In progress | [server/uc-06-respond-without-stalls.md](server/uc-06-respond-without-stalls.md) |
| UC-07 | Reconnect after a lost connection | `pkg/server` | In progress | [server/uc-07-reconnect.md](server/uc-07-reconnect.md) |
| UC-08 | Get a match record | `pkg/server`, `pkg/record`, `bindings/records` | In progress | [server/uc-08-get-a-match-record.md](server/uc-08-get-a-match-record.md) |
| UC-09 | Save and continue a game | `pkg/server`, `pkg/record`, `bindings/host` | In progress | [server/uc-09-save-and-continue.md](server/uc-09-save-and-continue.md) |
| UC-10 | Change settings | `internal/settings`, `bindings/prefs`, `frontend` | In progress | [app/uc-10-change-settings.md](app/uc-10-change-settings.md) |
| UC-11 | Look at a card | `frontend`, `bindings/assets` | Implemented | [app/uc-11-look-at-a-card.md](app/uc-11-look-at-a-card.md) |
| UC-12 | See the table | `frontend` | In progress | [app/uc-12-see-the-table.md](app/uc-12-see-the-table.md) |
| UC-13 | Take actions | `frontend` | Implemented | [app/uc-13-take-actions.md](app/uc-13-take-actions.md) |
| UC-14 | Follow the stack | `frontend` | Implemented | [app/uc-14-follow-the-stack.md](app/uc-14-follow-the-stack.md) |
| UC-15 | Read the history | `frontend` | Implemented | [app/uc-15-read-the-history.md](app/uc-15-read-the-history.md) |
| UC-16 | Run several copies on one computer | `internal/instance`, `main.go` | Implemented | [app/uc-16-run-several-copies.md](app/uc-16-run-several-copies.md) |
| UC-17 | Join a game found on the LAN | `pkg/server/lan`, `bindings/join`, `frontend` | Implemented | [server/uc-17-join-a-lan-game.md](server/uc-17-join-a-lan-game.md) |
| UC-18 | See a hidden card | `frontend`, `rules_engine` | Implemented | [app/uc-18-see-a-hidden-card.md](app/uc-18-see-a-hidden-card.md) |
| UC-19 | Create a game on a dedicated server | `pkg/server`, `frontend` | Implemented | [server/uc-19-create-on-a-dedicated-server.md](server/uc-19-create-on-a-dedicated-server.md) |
| UC-20 | Play with deck ratios | `pkg/server`, `rules_engine`, `frontend` | Implemented | [server/uc-20-deck-ratios.md](server/uc-20-deck-ratios.md) |
| UC-21 | Know when the game waits for me | `frontend` | Implemented | [app/uc-21-know-when-the-game-waits.md](app/uc-21-know-when-the-game-waits.md) |
| UC-22 | See why I can't act | `frontend`, `rules_engine` | Implemented | [app/uc-22-see-why-i-cant-act.md](app/uc-22-see-why-i-cant-act.md) |
| UC-23 | See what the active player does | `frontend`, `rules_engine` | Implemented | [app/uc-23-see-what-the-active-player-does.md](app/uc-23-see-what-the-active-player-does.md) |
| UC-24 | Follow fights and played cards | `frontend` | Implemented | [app/uc-24-follow-fights-and-played-cards.md](app/uc-24-follow-fights-and-played-cards.md) |
| UC-25 | See what others aim at | `frontend`, `pkg/server` | Implemented | [app/uc-25-see-what-others-aim-at.md](app/uc-25-see-what-others-aim-at.md) |
| UC-26 | Roll for the first player | `rules_engine`, `pkg/server`, `frontend` | Implemented | [app/uc-26-roll-for-the-first-player.md](app/uc-26-roll-for-the-first-player.md) |
| UC-27 | Join a server by its domain | `frontend` | Implemented | [server/uc-27-join-by-domain.md](server/uc-27-join-by-domain.md) |
| UC-28 | Play on after a server update | `pkg/server`, `rules_engine`, `frontend` | Implemented | [server/uc-28-play-on-after-a-server-update.md](server/uc-28-play-on-after-a-server-update.md) |
| UC-29 | A game ends by an idle limit | `pkg/server`, `frontend` | Implemented | [server/uc-29-idle-game-limits.md](server/uc-29-idle-game-limits.md) |
| UC-30 | Roll back a mistake (Godmode) | `pkg/server`, `pkg/record`, `frontend` | Implemented | [app/uc-30-roll-back-a-mistake.md](app/uc-30-roll-back-a-mistake.md) |
| UC-31 | Undo a step by vote (Soft) | `pkg/server`, `rules_engine`, `frontend` | Implemented | [app/uc-31-undo-a-step-by-vote.md](app/uc-31-undo-a-step-by-vote.md) |
| UC-32 | Change the language | `frontend`, `internal/settings` | Implemented | [app/uc-32-change-the-language.md](app/uc-32-change-the-language.md) |
| UC-33 | Check a translation | `frontend`, `mise.toml` | Implemented | [translate/uc-33-check-a-translation.md](translate/uc-33-check-a-translation.md) |
| UC-34 | Show own card images | `internal/assets`, `pkg/card_db` | Implemented | [translate/uc-34-show-own-card-images.md](translate/uc-34-show-own-card-images.md) |
| UC-35 | The host ends the game | `pkg/server`, `frontend` | Implemented | [server/uc-35-host-ends-the-game.md](server/uc-35-host-ends-the-game.md) |
| UC-36 | See a card flip | `rules_engine`, `bindings/assets`, `frontend` | Implemented | [app/uc-36-see-a-card-flip.md](app/uc-36-see-a-card-flip.md) |
| UC-37 | Seat the players in a random order | `pkg/server`, `frontend` | Implemented | [server/uc-37-random-seats.md](server/uc-37-random-seats.md) |
| UC-38 | Check a situation on the website | `frontend/src/site`, `cmd/website` | Implemented | [website/uc-38-check-a-situation-on-the-website.md](website/uc-38-check-a-situation-on-the-website.md) |
| UC-39 | Pick a character in a draft | `frontend`, `pkg/server` | Implemented | [app/uc-39-pick-a-character-in-a-draft.md](app/uc-39-pick-a-character-in-a-draft.md) |
| UC-40 | Rooms on the table | `frontend`, `pkg/server`, `rules_engine` | Implemented | [app/uc-40-rooms-on-the-table.md](app/uc-40-rooms-on-the-table.md) |
| UC-41 | Host a challenge | `frontend`, `internal/settings`, `pkg/server` | Implemented | [server/uc-41-host-a-challenge.md](server/uc-41-host-a-challenge.md) |
| UC-42 | Play a challenge | `frontend`, `rules_engine` | Implemented | [app/uc-42-play-a-challenge.md](app/uc-42-play-a-challenge.md) |
| UC-43 | Update the app | `internal/update`, `bindings/updater`, `frontend` | Implemented | [app/uc-43-update-the-app.md](app/uc-43-update-the-app.md) |
| UC-44 | Manage records | `bindings/records`, `internal/replay`, `frontend` | Implemented | [app/uc-44-manage-records.md](app/uc-44-manage-records.md) |
| UC-45 | Watch a record | `bindings/records`, `internal/replay`, `frontend` | Implemented | [app/uc-45-watch-a-record.md](app/uc-45-watch-a-record.md) |
| UC-46 | See what the turn owes | `frontend` | Implemented | [app/uc-46-see-what-the-turn-owes.md](app/uc-46-see-what-the-turn-owes.md) |
| UC-47 | Play with bots | `frontend`, `pkg/server` | Implemented | [app/uc-47-play-with-bots.md](app/uc-47-play-with-bots.md) |
| UC-48 | Run the diagnostics | `internal/diag`, `bindings/probe`, `frontend` | Implemented | [app/uc-48-run-the-diagnostics.md](app/uc-48-run-the-diagnostics.md) |
| UC-49 | See a card under an item | `rules_engine`, `frontend` | Implemented | [app/uc-49-see-a-card-under-an-item.md](app/uc-49-see-a-card-under-an-item.md) |
| UC-50 | Build a situation on the website | `frontend/src/site` | In progress | [website/uc-50-build-a-situation-on-the-website.md](website/uc-50-build-a-situation-on-the-website.md) |
| UC-51 | Solve a stack step by step | `frontend/src/site`, `internal/website`, `rules_engine` | Implemented | [website/uc-51-solve-a-stack-step-by-step.md](website/uc-51-solve-a-stack-step-by-step.md) |
| UC-52 | Open a server's address in a browser | `pkg/server`, `pkg/server/cmd/server` | Implemented | [server/uc-52-help-page-in-a-browser.md](server/uc-52-help-page-in-a-browser.md) |
| UC-53 | Give ¢ to another player | `rules_engine`, `frontend` | Implemented | [app/uc-53-give-cents-to-another-player.md](app/uc-53-give-cents-to-another-player.md) |
| UC-54 | Play 2 vs 2 | `frontend`, `internal/settings`, `pkg/server`, `bindings/records` | Implemented | [app/uc-54-play-2-vs-2.md](app/uc-54-play-2-vs-2.md) |
| UC-55 | Play the controls tutorial | `frontend`, `bindings/host`, `pkg/server/internal/tutorial` | Implemented | [app/uc-55-play-the-controls-tutorial.md](app/uc-55-play-the-controls-tutorial.md) |
| UC-56 | A game survives an engine bug | `pkg/server`, `rules_engine`, `frontend` | Implemented | [server/uc-56-survive-an-engine-bug.md](server/uc-56-survive-an-engine-bug.md) |
| UC-57 | A busy server stays up | `pkg/server`, `pkg/server/cmd/server`, `frontend` | Implemented | [server/uc-57-busy-server.md](server/uc-57-busy-server.md) |
| UC-62 | Close the app while hosting | `main.go`, `bindings/host`, `pkg/server`, `frontend` | Implemented | [app/uc-62-close-the-app-while-hosting.md](app/uc-62-close-the-app-while-hosting.md) |
| UC-63 | Carry on after a crash | `frontend` | Implemented | [app/uc-63-carry-on-after-a-crash.md](app/uc-63-carry-on-after-a-crash.md) |
