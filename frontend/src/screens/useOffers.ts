// What the table's cards, players and decks offer the player: a glow, a
// click, or the reason why not.
import { useLayoutEffect, useMemo, useState } from 'react';
import type { Actions } from '../actions';
import { interact, noInteract, steadyClicks, type Interact } from '../components/Interact';
import { t } from '../i18n';
import type { Update } from '../protocol';
import { useApp } from '../store';
import { playerOf } from '../table';

// seatPicks is a replay's table (ADR 031, 4.10): nothing acts, but a
// click on another player's character card shows the table from there.
function seatPicks(bottom: number, pick: (seat: number) => Promise<void>, name: (seat: number) => string): Interact {
  return {
    ...noInteract,
    character: (player) =>
      player === bottom
        ? {}
        : {
            hint: t('replay.seat_pick', { player: name(player) }),
            onClick: () => {
              void pick(player);
            },
          },
  };
}

interface Table {
  game: Update;
  you: number;
  actions: Actions;
  canAct: boolean;
  replaying: boolean;
  name: (seat: number) => string;
}

// useOffers gives each part of the table its offer. The clicks stay the
// same functions while the offers change, so a card with the same look
// is not drawn again (37.19).
export function useOffers({ game, you, actions, canAct, replaying, name }: Table): Interact {
  const act = useApp((s) => s.act);
  const select = useApp((s) => s.select);
  const aiming = useApp((s) => s.aiming);
  const setAiming = useApp((s) => s.setAiming);
  const explain = useApp((s) => s.explain);
  // The viewer's own cards: a click on one asks why it can't be used.
  const mine = useMemo(() => {
    const p = playerOf(game.view, you);
    return new Set([p?.character.id, ...(p?.in_play ?? []).map((c) => c.id), ...(p?.hand ?? []).map((c) => c.id)]);
  }, [game, you]);
  const replaySeat = useApp((s) => s.replaySeat);
  const offers = canAct
    ? interact(actions, act, select, aiming, setAiming, explain, (id) => mine.has(id))
    : replaying
      ? seatPicks(you, replaySeat, name)
      : noInteract;
  const [clicks] = useState(steadyClicks);
  useLayoutEffect(() => {
    clicks.now(offers);
  });
  return clicks.steady(offers);
}
