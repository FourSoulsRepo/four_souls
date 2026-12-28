import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { fanPose, type FanPose } from '../feel';
import { t } from '../i18n';
import { counterColor, fearOf, playerCounters } from '../counters';
import { Role, type CardView, type PlayerView } from '../protocol';
import { useApp } from '../store';
import type { LinePart } from '../stack';
import { copiesOf, isCurse, isSoul, playerColor, soulCards, soulSlots, zeroSouls, type Position } from '../table';
import { teamName } from '../teams';
import { Card, type CardSize } from './Card';
import { Count, useCount, useFlip } from './Count';
import { HandCard, useHandGap } from './HandCard';
import type { Interact } from './Interact';
import { HiddenHand, RevealedHand } from './Pile';
import { BotText, PlayerName } from './BotIcon';
import { Part } from './StackPanel';
import { useZoom } from './useZoom';
import './PlayerArea.css';
import { rem } from '../uiScale';
import { handZone, objectZone, playerZone } from '../zones';

interface Props {
  player: PlayerView;
  name: string;
  position: Position;
  you: boolean;
  active: boolean;
  // asked: the game waits for this player now (15.95).
  asked: boolean;
  // winSouls is the soul value that wins; 0 when the view has none (V-30).
  winSouls: number;
  ui: Interact;
  // tools are the viewer's turn actions, shown by own name (15.19).
  tools?: ReactNode;
  // give is the Give ¢ button, by the own coins (28.4, ADR 041).
  give?: ReactNode;
  // doing is what this active player does now, for the others (15.30).
  doing?: LinePart[] | null;
  // watched: a record plays (10.2); the bottom seat is not the viewer's.
  watched?: boolean;
  // kicked: a vote emptied the seat for good (N-08, 19.187).
  kicked?: boolean;
  // deckAttacks are the active player's attacks only on the monster
  // deck (19.183).
  deckAttacks?: number;
  // nextAttack says who helps the active player's next attack (19.184).
  nextAttack?: string | undefined;
  // team is the player's team in a 2 vs 2 game, 0 or 1; null in a
  // free-for-all (ADR 040, item 8.3).
  team?: number | null;
  // mate: the player is the viewer's teammate.
  mate?: boolean;
}

// useSpent tells if a character or item is used up until it recharges.
// A card the turn's recharge readies lights up as the turn's banner
// shows, before the view is drawn (20.8).
function useSpent(): (c: CardView) => boolean {
  const charged = useApp((s) => s.charged);
  return (c) => (c.role === Role.character || c.role === Role.item) && !c.charged && !charged.includes(c.id);
}

// PlayerArea is one player's place at the table: name and counters,
// character and cards in play, and the hand for the viewer (V-02).
export function PlayerArea({ you, position, tools, give, watched, ...rest }: Props) {
  return you ? <OwnArea tools={tools} give={give} watched={watched} {...rest} /> : <OpponentArea position={position} {...rest} />;
}

// OpponentArea is another player's place (15.18): a small name with
// coins, the souls and the character with its live health and attack, the
// items, and the hand as fanned backs (F-07, F-08, H-17, H-21), or face
// up when the view sends it (19.5). Curses stand at the far left
// (15.55). At the top it mirrors the own area, the hand hanging past the top edge; in
// a side column everything stacks in a narrow column (F-09).
function OpponentArea({ player, name, position, active, asked, winSouls, ui, doing, kicked, deckAttacks = 0, nextAttack, team = null, mate = false }: Omit<Props, 'you' | 'tools' | 'give'>) {
  const size: CardSize = position === 'left' || position === 'right' ? 'small' : 'table';
  const pick = ui.player(player.id);
  const stats = useStats(player, t('zoom.effects_on', { player: name }));
  const spent = useSpent();
  const { character } = player;
  const items = (player.in_play ?? []).filter((c) => !isSoul(c) && !isCurse(c));
  return (
    <section
      className={`player player-${position} opponent${active ? ' active' : ''}${player.dead ? ' dead' : ''}${kicked ? ' kicked' : ''}${pick.highlight ? ` hl-${pick.highlight}` : ''}`}
      aria-label={name}
      data-zone={playerZone(player.id)}
      data-tour="opponent"
    >
      {player.hand ? (
        <RevealedHand playerId={player.id} cards={player.hand} size="small" />
      ) : (
        <HiddenHand playerId={player.id} count={player.hand_size} size="small" />
      )}
      <div className="opp-left">
        <Curses player={player} label={t('table.curses_of', { player: name })} size={size} ui={ui} />
        <div className="opp-status">
          <b className="opp-name">
            <PlayerDot player={player.id} />
            <PlayerName player={player.id} fallback={name} />
            {asked && <Hourglass player={player.id} />}
          </b>
          <span className="opp-line">
            <span className="opp-coins" title={t('table.coins')} aria-label={t('table.cents', { n: player.cents })}>
              <Coin />
              <Count value={player.cents} />
            </span>
            <TeamMark team={team} mate={mate} />
            <PlayerCounters player={player} />
            {player.dead && <span className="player-dead">{t('table.dead')}</span>}
            {kicked && (
              <span className="player-dead player-kicked" title={t('table.kicked_tip')}>
                {t('table.kicked')}
              </span>
            )}
          </span>
          {active && doing && <Activity parts={doing} />}
          {active && <Allowance player={player} deck={deckAttacks} />}
          {active && nextAttack && <NextAttack line={nextAttack} />}
          {pick.onClick && (
            <button type="button" className="flat-button small player-pick" onClick={pick.onClick}>
              <BotText text={t('table.choose', { player: name })} />
            </button>
          )}
        </div>
      </div>
      <div className="player-cards opp-character">
        <Souls player={player} winSouls={winSouls} ui={ui} />
        <Card
          cardRef={character.card}
          size={size}
          damage={character.damage}
          spent={spent(character)}
          counters={character.counters}
          fear={fearOf(player.counters)}
          copies={copiesOf(character)}
          stats={stats}
          objectId={character.id}
          player={player.id}
          {...ui.character(player.id, character.id)}
        />
      </div>
      <div {...cardsRow('opp-items', items)} role="group" aria-label={t('table.items_of', { player: name })}>
        {items.map((c) => (
          <PlayCard key={c.id} card={c} owner={player.id} size={size} ui={ui} />
        ))}
      </div>
    </section>
  );
}

// Coin is the game's coin image (15.38), or a drawn ¢ coin without the
// private images or when the image fails to load.
export function Coin() {
  const image = useApp((s) => s.icons.coin);
  const [broken, setBroken] = useState('');
  if (image !== '' && image !== broken) {
    return (
      <img
        className="coin coin-image"
        src={image}
        alt=""
        aria-hidden="true"
        draggable={false}
        onError={() => {
          setBroken(image);
        }}
      />
    );
  }
  return (
    <span className="coin" aria-hidden="true">
      ¢
    </span>
  );
}

// OwnCents is the viewer's big coin counter. It counts each change
// one cent at a time (20.11). While the pointer is on something to buy,
// it previews the price: "−N" beside the number, red when the cents
// are short.
function OwnCents({ cents }: { cents: number }) {
  const cost = useApp((s) => s.cost);
  const preview = cost === null ? '' : cost > cents ? ' cost-preview short' : ' cost-preview';
  return (
    <span className={`own-coins${preview}`} title={t('table.coins')} aria-label={t('table.cents', { n: cents })} data-tour="coins">
      <Coin />
      <Count value={cents} />
      {cost !== null && (
        <span className="cents-cost" role="status" aria-label={t('table.cents_cost', { n: cost })}>
          −{cost}
        </span>
      )}
    </span>
  );
}

// OwnArea is the viewer's place at the bottom edge (15.17): name, big
// coins and the turn actions at the left, any curses at the far left
// (15.55), the souls and the character centered with its live health
// and attack, items to its right, and the hand fanned below, partly
// off screen (F-05, F-06, H-02, H-03, H-15, H-18).
function OwnArea({ player, name, active, asked, winSouls, ui, tools, give, watched, deckAttacks = 0, nextAttack, team = null }: Omit<Props, 'you' | 'position'>) {
  const label = watched ? name : t('table.own_name', { player: name });
  const pick = ui.player(player.id);
  const stats = useStats(player, watched ? t('zoom.effects_on', { player: name }) : t('zoom.effects_you'));
  const hand = player.hand ?? [];
  // A replay with hands hidden (10.3) sends no hand: its backs fan out.
  const backs = player.hand ? 0 : player.hand_size;
  const spent = useSpent();
  const { character } = player;
  const items = (player.in_play ?? []).filter((c) => !isSoul(c) && !isCurse(c));
  const handRef = useRef<HTMLDivElement>(null);
  useHandGap(handRef, hand.map((c) => c.id).join(','));
  return (
    <section
      className={`player player-bottom own${active ? ' active' : ''}${player.dead ? ' dead' : ''}${pick.highlight ? ` hl-${pick.highlight}` : ''}`}
      aria-label={label}
      data-zone={playerZone(player.id)}
    >
      <div className="own-left">
        <Curses player={player} label={t('table.your_curses')} size="table" ui={ui} />
        <div className="own-status">
          <b className="own-name">
            <PlayerDot player={player.id} />
            {watched ? <PlayerName player={player.id} fallback={name} /> : label}
            {asked && <Hourglass player={player.id} />}
          </b>
          <OwnCents cents={player.cents} />
          <TeamMark team={team} mate={false} />
          {give}
          <PlayerCounters player={player} />
          {player.dead && <span className="player-dead">{t('table.dead')}</span>}
          {active && (
            <span className="player-allowance" aria-label={t('table.loot_left_label')} data-tour="loot-left">
              {t('table.loot_left', { n: player.loot_plays })}
            </span>
          )}
          {active && deckAttacks > 0 && (
            <span className="player-allowance">{t('table.attacks_left_deck', { n: player.attacks, deck: deckAttacks })}</span>
          )}
          {active && nextAttack && <NextAttack line={nextAttack} />}
          {pick.onClick && (
            <button type="button" className="flat-button small player-pick" onClick={pick.onClick}>
              {t('table.choose', { player: label })}
            </button>
          )}
        </div>
        {tools}
      </div>
      <div className="player-cards own-character">
        <Souls player={player} winSouls={winSouls} ui={ui} tour />
        <Card
          cardRef={character.card}
          size="table"
          damage={character.damage}
          spent={spent(character)}
          counters={character.counters}
          fear={fearOf(player.counters)}
          copies={copiesOf(character)}
          stats={stats}
          objectId={character.id}
          player={player.id}
          tour="character"
          {...ui.character(player.id, character.id)}
        />
      </div>
      <div {...cardsRow('own-items', items)} role="group" aria-label={t('table.your_items')} data-tour="items">
        {items.map((c) => (
          <PlayCard key={c.id} card={c} owner={player.id} size="table" ui={ui} />
        ))}
      </div>
      <div
        ref={handRef}
        className="hand"
        role="group"
        aria-label={t('table.your_hand')}
        data-zone={handZone(player.id)}
        data-tour="hand"
        style={fan(hand.length + backs)}
      >
        {hand.map((c, i) => (
          <HandCard key={c.id} card={c} ui={ui} pose={fanPose(i, hand.length)} />
        ))}
        {Array.from({ length: backs }, (_, i) => (
          <div key={i} className="hand-card" style={fanStyle(fanPose(i, backs))}>
            <Card size="table" back="loot" />
          </div>
        ))}
      </div>
    </section>
  );
}

// PlayerCounters are the counters on a player, not on a card (14.31).
// Each kind is a dot in its colour, the number and the kind's word; the
// tooltip says what it does. Fear shows on the player's character card
// instead (18.26). None, no element.
function PlayerCounters({ player }: { player: PlayerView }) {
  const list = playerCounters(player.counters);
  if (list.length === 0) {
    return null;
  }
  return (
    <span className="player-counters">
      {list.map((c) => (
        <span key={c.name} className="player-counter" role="img" aria-label={c.title} title={c.title} style={{ '--fill': counterColor(c.name) }}>
          <span className="player-counter-dot" aria-hidden="true" />
          <Count value={c.count} />
          <span className="player-counter-word" aria-hidden="true">
            {c.word}
          </span>
        </span>
      ))}
    </span>
  );
}

// Souls are a player's soul crystals left of the character (V-30,
// V-31): filled slots are gained souls, empty ones what is left to
// win. They fill from the bottom up. Each filled one holds its soul
// card, which is not on the table (V-43). A soul worth 0 is one more
// crystal on top, grey and empty: not in the count (19.269).
function Souls({ player, winSouls, ui, tour = false }: { player: PlayerView; winSouls: number; ui: Interact; tour?: boolean }) {
  const cards = soulCards(player);
  // The crystals fill and empty one at a time (20.11).
  const souls = useCount(Math.max(player.souls, cards.length));
  const slots = soulSlots(souls, winSouls);
  const label = t('table.souls', { souls: player.souls, n: slots.length });
  return (
    <div className="souls" role="group" aria-label={label} title={label} data-tour={tour ? 'souls' : undefined}>
      {slots.map((filled, i) => {
        const card = filled ? cards.at(i) : undefined;
        return (
          // A slot is only its place in the row, so the index is its key.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <SoulCrystal key={i} filled={filled} card={card} own={card?.id === player.character.id} ui={ui} />
        );
      })}
      {zeroSouls(player).map((c) => (
        <SoulCrystal key={`zero-${String(c.id)}`} filled={false} zero card={c} own={false} ui={ui} />
      ))}
    </div>
  );
}

// SoulCrystal is one soul slot. Hovering a filled one, or a long touch,
// zooms its card, a killed monster or a bonus soul (V-43); an effect
// that aims at the soul aims at the crystal. A character's own soul
// value (own) only zooms: the character card stays its zone. A zero
// one is a soul worth 0: grey and empty, yet it zooms and is picked
// like any soul (19.269).
function SoulCrystal({ filled, zero = false, card, own, ui }: { filled: boolean; zero?: boolean; card?: CardView; own: boolean; ui: Interact }) {
  const soul = card && !own ? card : undefined;
  const pick = soul ? ui.object(soul.id) : {};
  const zoom = useZoom(card?.card, card !== undefined);
  const name = useApp((s) => (card ? (s.cards.get(card.card)?.name ?? card.card) : ''));
  const ref = useRef<HTMLSpanElement>(null);
  useFlip(ref, filled ? 1 : 0);
  // As a card a flight took away (Card.tsx).
  const lifted = useApp((s) => soul !== undefined && s.lifted.includes(soul.id));
  return (
    <span
      ref={ref}
      className={`soul-slot${filled ? ' filled' : ''}${zero ? ' zero' : ''}${lifted ? ' flown' : ''}${pick.highlight ? ` hl-${pick.highlight}` : ''}`}
      data-zone={soul ? objectZone(soul.id) : undefined}
      role={pick.onClick ? 'button' : card ? 'img' : undefined}
      aria-label={card ? t('table.soul', { card: name }) : undefined}
      // An empty title hides the row's tooltip: the zoom shows instead.
      title={card ? '' : undefined}
      onClick={pick.onClick}
      {...zoom}
    />
  );
}

// Curses are the curses a player carries, apart from the items, at the
// far left of the player (V-42). None, no group: the area keeps its
// size (V-23).
function Curses({ player, label, size, ui }: { player: PlayerView; label: string; size: CardSize; ui: Interact }) {
  const curses = (player.in_play ?? []).filter(isCurse);
  if (curses.length === 0) {
    return null;
  }
  return (
    <div {...cardsRow('curses', curses)} role="group" aria-label={label}>
      {curses.map((c) => (
        <PlayCard key={c.id} card={c} owner={player.id} size={size} ui={ui} />
      ))}
    </div>
  );
}

// Activity is what the active player does now, as the stack words it:
// "Ann attacks Pooter" (15.30, V-21).
function Activity({ parts }: { parts: LinePart[] }) {
  return (
    <span className="player-activity" role="status" aria-label={parts.map((p) => p.text).join('')}>
      {parts.map((p, i) => (
        // A line's parts never change order, so the index is a stable key.
        // eslint-disable-next-line @eslint-react/no-array-index-key
        <Part key={i} part={p} />
      ))}
    </span>
  );
}

// Allowance is what the active player may still do this turn; deck
// of the attacks are only on the monster deck (19.183).
function Allowance({ player, deck }: { player: PlayerView; deck: number }) {
  return (
    <span className="player-allowance" aria-label={t('table.allowance')}>
      <span>{t('table.loot_left', { n: player.loot_plays })}</span> ·{' '}
      <span>{deck > 0 ? t('table.attacks_left_deck', { n: player.attacks, deck }) : t('table.attacks_left', { n: player.attacks })}</span> ·{' '}
      <span>{t('table.shop_left', { n: player.purchases })}</span>
    </span>
  );
}

// NextAttack says who helps the active player's next attack and who
// shares its rewards, for everyone (19.184, 19.185).
function NextAttack({ line }: { line: string }) {
  return <span className="player-allowance player-next-attack">{t('table.next_attack', { line })}</span>;
}

// useStats is a character's live stats, its print and their sources
// (15.92, V-41). effectsOn titles the zoom's list of the hidden effects
// on the player (18.32, 18.34). The same object while none of them
// changes, so the card is not drawn for it.
function useStats({ hp, atk, printed_hp, printed_atk, sources }: PlayerView, effectsOn: string) {
  return useMemo(() => ({ hp, atk, printed_hp, printed_atk, sources, effectsOn }), [hp, atk, printed_hp, printed_atk, sources, effectsOn]);
}

// NO_UNDER is a card with no cards under it; a shared value, so it is
// not new each render.
const NO_UNDER: string[] = [];

// cardsRow is the class and style of a row of cards in play. A card
// under one of them shows its top band above it (19.244), which the
// row's scroll would clip: the row then reaches up by the highest
// band, padded as far, so every card keeps its place. That strip lets
// the pointer through to what lies under it; the cards take it.
function cardsRow(kind: string, cards: CardView[]): { className: string; style?: CSSProperties } {
  const n = Math.max(0, ...cards.map((c) => c.under?.length ?? 0));
  if (n === 0) {
    return { className: `player-cards ${kind}` };
  }
  return { className: `player-cards ${kind} has-under`, style: { '--under-n': n } };
}

// PlayCard is a character or item in play; owner's dice look draws the
// numbers it keeps (15.67). The cards under it lie behind it, face up
// and a little higher, so their top band shows above it, as on a real
// table: each one a band higher, the first put under at the top.
// Hovering a band zooms that card, and the card's own zoom shows them
// beside it (19.244). The holder stays when none are under it, so a
// card caught or let go never pops the item in again; with cards under
// it, it takes the `under` layer, so a band over the board shows.
function PlayCard({ card, owner, size, ui }: { card: CardView; owner: number; size: CardSize; ui: Interact }) {
  const spent = useSpent();
  const under = card.under ?? NO_UNDER;
  const name = useApp((s) => s.cards.get(card.card)?.name ?? card.card);
  return (
    <div className={`card-holder${under.length > 0 ? ' has-under' : ''}`}>
      {under.length > 0 && (
        <div className="card-under" role="group" aria-label={t('table.under', { card: name })}>
          {under.map((c, i) => (
            // The cards under a card keep their order: the first lies lowest.
            // eslint-disable-next-line @eslint-react/no-array-index-key
            <div key={i} className="card-under-peek" style={{ '--under-place': under.length - i }}>
              <Card cardRef={c} size={size} />
            </div>
          ))}
        </div>
      )}
      <Card
        cardRef={card.card}
        size={size}
        damage={card.damage}
        spent={spent(card)}
        counters={card.counters}
        copies={copiesOf(card)}
        under={under}
        dice={card.dice}
        owner={owner}
        monster={card.stats}
        objectId={card.id}
        {...ui.object(card.id)}
      />
    </div>
  );
}

// fanStyle turns and drops a card back by its place in the fan, as
// HandCard does a hand card.
function fanStyle(pose: FanPose): CSSProperties {
  return { '--fan-angle': `${String(pose.angle)}deg`, '--fan-drop': rem(pose.drop) };
}

// fan spaces a hand of n cards: more overlap the more cards there are,
// so a big hand still fits (H-03). Each card's turn and drop is its
// own (fanPose, 20.5).
function fan(n: number): CSSProperties {
  const overlap = n <= 3 ? 20 : Math.min(64, 20 + (n - 3) * 7);
  return { '--fan-overlap': rem(overlap) };
}

// TeamMark is a player's team in a 2 vs 2 game (ADR 040, item 8.3):
// "Team A" or "Team B" in words, so it reads without colour too; each
// team has its own tint. The viewer's teammate says "teammate". None
// in a free-for-all.
function TeamMark({ team, mate }: { team: number | null; mate: boolean }) {
  if (team === null) {
    return null;
  }
  const name = teamName(team);
  return (
    <span className={`team-mark team-${team === 0 ? 'a' : 'b'}${mate ? ' mate' : ''}`} data-team={team}>
      {mate ? t('table.team_mate', { team: name }) : name}
    </span>
  );
}

// PlayerDot is the player's own color by their name; the stack names
// them in it (15.21, S-03).
function PlayerDot({ player }: { player: number }) {
  return <span className="player-dot" style={{ background: playerColor(player) }} aria-hidden="true" />;
}

// Hourglass marks the player the game waits for, on every screen
// (15.95, V-52). A shape in the player's color, not a hue alone, so
// color-blind players read it too.
function Hourglass({ player }: { player: number }) {
  return (
    <svg className="player-asked" viewBox="0 0 12 16" role="img" aria-label={t('table.asked')} style={{ color: playerColor(player) }}>
      <path d="M1 1h10M1 15h10M2 1c0 4 3 5 3 7s-3 3-3 7M10 1c0 4-3 5-3 7s3 3 3 7" />
      <path className="player-asked-sand" d="M3.5 4h5L6 7zM3 14.5c0-2 3-3 3-3s3 1 3 3z" />
    </svg>
  );
}
