import { motion } from 'motion/react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { diceDelays, diceImage } from '../dice';
import { seatMarks } from '../lobby';
import { drawTime, otherPose, ownPose, type DrawPath, type DrawPose } from '../draw';
import { bezier, curves, feel } from '../feel';
import { t } from '../i18n';
import { reducedMotion } from '../motionPref';
import type { Effect } from '../effects';
import { centerOf, sample, type Point } from '../pose';
import { playSound, type Sound } from '../sounds';
import { useApp, type Big, type Playing } from '../store';
import { BotText } from './BotIcon';
import { calmFade } from './calm';
import { Card } from './Card';
import { Die, DieCube } from './Die';
import { playerColor } from '../table';
import { Coin } from './PlayerArea';
import './Effects.css';
import { lunge } from './lunge';
import { fade, hits, skulls } from './marks';
import { turnBanner } from './turn';
import { Tuck } from './Tuck';
import { px, rem } from '../uiScale';
import { findZone, firstZone, parseZone, zoneBox, zoneCenter } from '../zones';

// The size of a table card, for flying cards, in screen px (ST-10).
const cardW = () => px(80);
const cardH = () => px(112);
// The width of a large card (size-zoom); its height follows.
const zoomW = () => px(320);
const zoomH = () => (zoomW() * 112) / 80;
// The width of a hand card (size-hand).
const handW = () => px(100);

// playedWidth is the width of the large played card, or of a choice's
// kept card (20.22), when it is the first of the zones on screen, else 0.
function playedWidth(zones: string[]): number {
  const z = zones.find((z) => findZone(z));
  const kind = z && parseZone(z)?.kind;
  return z && (kind === 'played' || kind === 'kept') ? (zoneBox([z])?.width ?? 0) : 0;
}

// middle is the centre of the window, where large cards show.
function middle(): Point {
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

// Effects draws the event effect playing now (7.6). Each effect calls
// done when its animation ends; playback then goes on. Cards that place
// effects left on their slots stay below it (19.3).
export function Effects() {
  const playing = useApp((s) => s.playing);
  const placed = useApp((s) => s.placed);
  const big = useApp((s) => s.big);
  return (
    <>
      {placed.length > 0 && (
        <div className="effects">
          {placed.map((p) => (
            <div
              key={p.key}
              className="effect-fly"
              style={{ transform: `translate(${String(p.x)}px, ${String(p.y)}px)` }}
              data-testid="placed"
            >
              <Card cardRef={p.card} size="table" />
            </div>
          ))}
        </div>
      )}
      {big && (
        <div className="effects">
          <BigPlayed key={big.key} big={big} />
        </div>
      )}
      {playing && (
        <div className="effects" data-testid={`effect-${playing.effect.kind}`}>
          <Effect key={playing.key} playing={playing} />
        </div>
      )}
    </>
  );
}

// eslint-disable-next-line complexity -- one flat switch over the effect kinds
function Effect({ playing }: { playing: Playing }) {
  const { effect, scale, done } = playing;
  // A die is drawn in its roller's look (15.6).
  const image = useApp((s) => (effect.kind === 'dice' ? diceImage(s.dice, s.game?.seats, effect.player) : ''));
  // The turn banner is drawn by hand; it puts the robot before a bot's name (23.12).
  const seats = useApp((s) => s.game?.seats);
  const marks = seatMarks(seats);
  const duration = (seconds: number) => seconds * scale;
  // calm: what flies, turns or grows fades in place instead (37.16).
  const [calm] = useState(reducedMotion);
  switch (effect.kind) {
    case 'fly':
    case 'place':
      return (
        <Fly
          from={effect.from}
          to={effect.to}
          card={effect.card}
          back={effect.back}
          playing={playing}
          stay={effect.kind === 'place'}
          large={effect.middle}
          sound={effect.kind === 'fly' && !effect.middle ? effect.sound : undefined}
          start={effect.kind === 'fly' && effect.start}
        />
      );
    case 'tuck':
      return <Tuck deck={effect.deck} cards={effect.cards} tag={effect.tag} playing={playing} />;
    case 'draw':
      return <Draw from={effect.from} to={effect.to} card={effect.card} own={effect.own} pace={effect.pace} playing={playing} />;
    case 'steal':
      return <CentsFlight {...effect} look={feel.steal} text={t('effect.stolen', { n: effect.amount })} playing={playing} />;
    case 'give':
      return <CentsFlight {...effect} look={feel.give} text={`+${String(effect.amount)}¢`} playing={playing} />;
    case 'popup':
      return <Popup at={effect.at} text={effect.text} tone={effect.tone} playing={playing} />;
    case 'dice':
      if (effect.thrown) {
        return <ThrownDie values={effect.dice ?? [effect.value]} label={effect.label} image={image} playing={playing} />;
      }
      return (
        <ChangedDie
          value={effect.value}
          old={effect.old}
          source={effect.source}
          label={effect.label}
          player={effect.player}
          image={image}
          playing={playing}
        />
      );
    case 'banner':
      return calm ? (
        // anim: banner
        <CalmFade className="effect-center effect-banner" seconds={duration(effect.long ? feel.banner.long : feel.banner.time)} done={done}>
          <BotText text={effect.text} />
        </CalmFade>
      ) : (
        // anim: banner
        <motion.div
          className="effect-center effect-banner"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.9, 1, 1, 1] }}
          transition={{
            duration: duration(effect.long ? feel.banner.long : feel.banner.time),
            times: [...(effect.long ? feel.banner.longTimes : feel.banner.times)],
          }}
          onAnimationComplete={done}
        >
          <BotText text={effect.text} />
        </motion.div>
      );
    case 'turn':
      return (
        <Layered
          playing={playing}
          start={(done) => {
            turnBanner(effect.text, marks, effect.own, scale, done);
          }}
        />
      );
    case 'reveal':
      return calm ? (
        // anim: reveal
        <CalmFade className="effect-center" seconds={duration(feel.reveal.time)} stays={effect.hold ?? false} done={done}>
          <Card cardRef={effect.card} size="zoom" />
        </CalmFade>
      ) : (
        <Reveal card={effect.card} deck={effect.deck} hold={effect.hold ?? false} playing={playing} />
      );
    case 'played':
      // Playback goes on feel.played.wait after it shows; it stays (20.9).
      return (
        <Layered
          playing={playing}
          start={(done) => {
            showPlayed(effect, playing.key, scale);
            window.setTimeout(done, feel.played.wait * 1000 * scale);
          }}
        />
      );
    case 'lunge':
      return (
        <Layered
          playing={playing}
          start={(done) => {
            lunge(effect.from, effect.to, effect.amount, scale, done, effect.lethal);
          }}
        />
      );
    case 'hits':
      return (
        <Layered
          playing={playing}
          start={(done) => {
            hits(effect.hits, scale, done);
          }}
        />
      );
    case 'deaths':
      return (
        <Layered
          playing={playing}
          start={(done) => {
            skulls(effect.at, scale, done, effect.sound, effect.player);
          }}
        />
      );
    case 'leave':
      return (
        <Layered
          playing={playing}
          start={(done) => {
            const show = fade(effect.at, scale, done);
            const stop = useApp.subscribe((s, old) => {
              if (s.game !== old.game) {
                stop();
                show();
              }
            });
          }}
        />
      );
    case 'sound':
      // Nothing moves: the sound plays and a short beat holds the rest (18.14).
      return (
        <Layered
          playing={playing}
          start={(done) => {
            playSound(effect.sound);
            window.setTimeout(done, duration(feel.sound.time) * 1000);
          }}
        />
      );
  }
}

// started is the last layered effect started: Strict Mode runs effects
// twice.
let started = 0;

// Layered starts an effect that plays in its own layer (lunge.ts,
// marks.ts) and calls done when playback may go on.
function Layered({ playing, start }: { playing: Playing; start: (done: () => void) => void }) {
  useEffect(() => {
    if (playing.key > started) {
      started = playing.key;
      start(playing.done);
    }
  }, [playing, start]);
  return null;
}

// useSkip ends an effect at once when it has nowhere to play.
function useSkip(skip: boolean, done: () => void) {
  useEffect(() => {
    if (skip) {
      done();
    }
  }, [skip, done]);
}

// useEnd ends an effect after seconds. A timer, not Motion's
// onAnimationComplete: when the last pose is still, WebKit tells of the
// end late or never (19.315).
function useEnd(seconds: number, done: () => void) {
  const end = useEffectEvent(done);
  useEffect(() => {
    const id = window.setTimeout(() => {
      end();
    }, seconds * 1000);
    return () => {
      window.clearTimeout(id);
    };
  }, [seconds]);
}

// CalmFade shows its children where they are for seconds, after delay,
// then calls done: they fade in and out, or stay (calm.ts, 37.16).
function CalmFade({
  seconds,
  delay = 0,
  stays = false,
  done,
  ...box
}: { seconds: number; delay?: number; stays?: boolean; done?: (() => void) | undefined } & ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // anim: fly, reveal, banner, popup, dice, roll-shot
    const a = ref.current && calmFade(ref.current, seconds, { delay, stays });
    return () => {
      a?.cancel();
    };
  }, [seconds, delay, stays]);
  useEnd(delay + seconds, () => done?.());
  return <div ref={ref} {...box} />;
}

// Fly moves a card from one zone to another, at a table card's size. A
// card a held reveal left large in the middle starts there and shrinks
// to that size on its way (15.73). With less motion the card fades in
// where it lands, and stays until its place shows it.
function Fly({
  from,
  to,
  card,
  back,
  playing,
  stay = false,
  large = false,
  sound,
  start = false,
}: {
  from: string[];
  to: string[];
  card: string | undefined;
  back: Parameters<typeof Card>[0]['back'];
  playing: Playing;
  // stay leaves the card where it landed until the next view (19.3).
  stay?: boolean;
  // large: the card starts large in the middle.
  large?: boolean | undefined;
  // sound plays once as the card leaves (18.7).
  sound?: Sound;
  // start: a starting item, at the start-of-game screen's pace (20.22).
  start?: boolean | undefined;
}) {
  // Read the zones once, when the effect starts. A card leaving the
  // large played card starts at its size (15.74).
  const [path] = useState(() => ({ a: large ? middle() : zoneCenter(from), b: zoneCenter(to), grow: playedWidth(from) / cardW() }));
  useSkip(!path.a || !path.b, playing.done);
  const [calm] = useState(reducedMotion);
  const flies = Boolean(path.a && path.b);
  // A timer, so StrictMode's second mount does not play it twice.
  useEffect(() => {
    if (!flies || !sound) {
      return;
    }
    const id = window.setTimeout(() => {
      playSound(sound);
    }, 0);
    return () => {
      window.clearTimeout(id);
    };
  }, [flies, sound]);
  if (!path.a || !path.b) {
    return null;
  }
  const { a, b } = path;
  const land = () => {
    if (stay && card) {
      useApp.setState((s) => ({ placed: [...s.placed, { key: playing.key, card, x: b.x - cardW() / 2, y: b.y - cardH() / 2 }] }));
    }
    playing.done();
  };
  if (calm) {
    return (
      // anim: fly
      <CalmFade
        className="effect-fly"
        style={{ transform: `translate(${String(b.x - cardW() / 2)}px, ${String(b.y - cardH() / 2)}px)` }}
        seconds={feel.calm.fly * playing.scale}
        stays
        done={land}
      >
        <Card cardRef={card} back={back} size="table" />
      </CalmFade>
    );
  }
  // The card's own size; it ends at a table card's.
  const [w, h] = large ? [zoomW(), zoomH()] : [cardW(), cardH()];
  const { fly, start: s } = feel;
  const [time, curve] = large ? [fly.fromMiddle, fly.curve] : start ? [s.keep, s.keepCurve] : [fly.time, fly.curve];
  return (
    // anim: fly
    <motion.div
      className="effect-fly"
      initial={{ x: a.x - w / 2, y: a.y - h / 2, scale: large ? 1 : path.grow || 0.9 }}
      animate={{ x: b.x - w / 2, y: b.y - h / 2, scale: cardW() / w }}
      transition={{ duration: time * playing.scale, ease: bezier(curve) }}
      onAnimationComplete={land}
    >
      <Card cardRef={card} back={back} size={large ? 'zoom' : 'table'} />
    </motion.div>
  );
}

// How many poses a drawn card's keyframes take per second.
const drawFrames = 60;

// drawFrame is a pose as the drawn card's keyframes: the outer box
// moves and scales a large card; the inner one turns it.
function drawFrame(p: DrawPose, offset: number, opacity = 1): { move: Keyframe; turn: Keyframe } {
  const at = `translate(${(p.x - zoomW() / 2).toFixed(1)}px, ${(p.y - zoomH() / 2).toFixed(1)}px) scale(${p.scale.toFixed(4)})`;
  return { move: { offset, opacity, transform: at }, turn: { offset, transform: `perspective(${rem(1000)}) rotateY(${p.turn.toFixed(1)}deg)` } };
}

// drawKeys is a draw's keyframes over its time. Calm (reduced
// motion): an own card shows at the show spot, face up, and fades.
// An open card (another player's, from the discard) stays face up.
function drawKeys(own: boolean, path: DrawPath, calm: boolean, open: boolean): { move: Keyframe; turn: Keyframe }[] {
  if (calm) {
    const at = ownPose(feel.draw.show, path);
    return [0, 0.1, 0.85, 1].map((o, i) => drawFrame(at, o, i === 1 || i === 2 ? 1 : 0));
  }
  const pose = own ? ownPose : otherPose;
  return sample(drawTime(own), drawFrames, (t, offset) => {
    const at = pose(t, path);
    return drawFrame(open ? { ...at, turn: 0 } : at, offset);
  });
}

// Draw plays a looted card (20.7, ADR 027 "Draw"). The viewer's own
// card rises from the deck, turns face up on its way to the show spot,
// holds there a moment, then goes into the hand: they see each card
// before it joins the hand. Another player's flies deck to hand, back
// only; one from the loot discard shows its face, as it is public. Each draw is its own effect, so one card is in the air at a
// time. Sounds: loot-draw as an own card leaves, loot-land as it lands;
// loot-draw-other for another player's. Reduced motion: an own card
// shows at the show spot and fades; another player's only sounds.
function Draw({
  from,
  to,
  card,
  own,
  pace,
  playing,
}: {
  from: string[];
  to: string[];
  card: string | undefined;
  own: boolean;
  pace: number;
  playing: Playing;
}) {
  const moveRef = useRef<HTMLDivElement>(null);
  const turnRef = useRef<HTMLDivElement>(null);
  const [calm] = useState(reducedMotion);
  const [path] = useState((): DrawPath | null => {
    const deck = zoneBox(from);
    const hand = zoneCenter(to);
    if (!deck || !hand) {
      return null;
    }
    const d = feel.draw;
    const deckScale = deck.width / zoomW();
    return {
      deck: centerOf(deck),
      deckScale,
      ...(own ? { show: { x: window.innerWidth * d.spotX, y: window.innerHeight * d.spotY } } : {}),
      showScale: px(d.spot) / zoomW(),
      hand,
      handScale: own ? handW() / zoomW() : deckScale,
    };
  });
  const open = !own && card !== undefined;
  const [keys] = useState(() => (path ? drawKeys(own, path, calm, open) : []));
  useSkip(!path, playing.done);
  const { done, scale } = playing;
  useEffect(() => {
    if (!path) {
      return;
    }
    const ms = drawTime(own) * pace * scale * 1000;
    // A timer, so StrictMode's second mount does not sound twice.
    const out = window.setTimeout(() => {
      playSound(own ? 'lootDraw' : 'lootDrawOther');
    }, 0);
    const land = window.setTimeout(() => {
      if (own) {
        playSound('lootLand');
      }
      done();
    }, ms);
    const timing = { duration: ms, fill: 'forwards' } as const;
    // anim: loot-draw
    const parts = [moveRef.current?.animate(keys.map((k) => k.move), timing), turnRef.current?.animate(keys.map((k) => k.turn), timing)];
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(land);
      for (const p of parts) {
        p?.cancel();
      }
    };
  }, [path, keys, own, pace, scale, done]);
  // A calm draw of another player's card only sounds.
  if (!path || (calm && !own)) {
    return null;
  }
  const start = keys.at(0);
  return (
    <div
      ref={moveRef}
      className="effect-draw"
      style={{ transform: String(start?.move.transform ?? ''), opacity: Number(start?.move.opacity ?? 1) }}
      data-testid="drawn-card"
      data-own={own}
    >
      <div ref={turnRef} className="effect-draw-turn" style={{ transform: String(start?.turn.transform ?? '') }}>
        {(own || open) && (
          <div className="effect-draw-face">
            <Card cardRef={card} back="loot" size="zoom" />
          </div>
        )}
        <div className="effect-draw-face effect-draw-back">
          <Card back="loot" size="zoom" />
        </div>
      </div>
    </div>
  );
}

// Reveal shows a card large (15.73): it grows out of its deck to the
// middle and stays a moment. Held, it ends there for the move after it;
// else it shrinks back onto the deck, where the card stays.
function Reveal({ card, deck, hold, playing }: { card: string; deck: string[]; hold: boolean; playing: Playing }) {
  const [from] = useState(() => {
    const r = zoneBox(deck);
    const m = middle();
    const c = r && centerOf(r);
    return c && { x: c.x - m.x, y: c.y - m.y, scale: Math.min(1, r.width / zoomW()) };
  });
  // Without the deck on screen, the card fades in and out in the middle.
  const off = from ?? { x: 0, y: 0, scale: 0.8 };
  const fade = from ? 1 : 0;
  const end = hold ? { x: 0, y: 0, scale: 1, opacity: 1 } : { ...off, opacity: 0 };
  // A held card ends in a still pose.
  const time = feel.reveal.time * playing.scale;
  useEnd(time, playing.done);
  return (
    // anim: reveal
    <motion.div
      className="effect-center"
      initial={{ x: off.x, y: off.y, scale: off.scale, opacity: fade }}
      animate={{
        x: [off.x, 0, 0, end.x, end.x],
        y: [off.y, 0, 0, end.y, end.y],
        scale: [off.scale, 1, 1, end.scale, end.scale],
        opacity: [fade, 1, 1, hold ? 1 : fade, end.opacity],
      }}
      transition={{ duration: time, times: [...feel.reveal.times], ease: bezier(feel.reveal.curve) }}
    >
      <Card cardRef={card} size="zoom" />
    </motion.div>
  );
}

// cardOffset is where a zone's card is, from the middle, and the scale
// that makes a large card its size; null when the zone is not drawn.
function cardOffset(zones: string[], width: (r: DOMRect) => number): { x: number; y: number; scale: number } | null {
  const r = zoneBox(zones);
  if (!r) {
    return null;
  }
  const [c, m] = [centerOf(r), middle()];
  return { x: c.x - m.x, y: c.y - m.y, scale: Math.min(1, width(r) / zoomW()) };
}

// showPlayed shows another player's card large (20.9): it plays
// card-play-other as it shows, and stays after its effect ends.
function showPlayed(effect: Extract<Effect, { kind: 'played' }>, key: number, scale: number): void {
  useApp.setState({ big: { key, card: effect.card, who: effect.who, from: effect.from, to: effect.to, scale } });
  playSound('cardPlayOther');
}

// BigPlayed is another player's loot card shown large (15.31, 15.74,
// 20.9, ADR 027 "Others' plays"): it rises from their hand to the
// middle with "Ann plays", stays while the game goes on, then shrinks
// into the stack panel, to the size of a hand card. With less motion it
// only fades in and out in the middle.
function BigPlayed({ big }: { big: Big }) {
  const { key, card, who, from, to, scale } = big;
  const { rise, stay, leave, riseCurve, leaveCurve } = feel.played;
  const [calm] = useState(reducedMotion);
  const [a] = useState(() => (calm ? null : cardOffset(from, cardW)));
  // b is where it leaves to, found as it leaves: the stack panel is
  // drawn by then. undefined while it stays; null fades it in place.
  const [b, setB] = useState<{ x: number; y: number; scale: number } | null | undefined>(undefined);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setB(calm ? null : cardOffset(to, handW));
    }, stay * 1000 * scale);
    return () => {
      window.clearTimeout(t);
    };
  }, [calm, to, stay, scale]);
  const gone = () => {
    if (b !== undefined) {
      useApp.setState((s) => (s.big?.key === key ? { big: null } : {}));
    }
  };
  const start = a ?? { x: 0, y: 0, scale: calm ? 1 : 0.6 };
  const end = b ?? { x: 0, y: 0, scale: 1 };
  const leaving = b !== undefined;
  return (
    // anim: played
    <motion.div
      className="effect-center"
      initial={{ x: start.x, y: start.y, scale: start.scale, opacity: 0 }}
      animate={leaving ? { x: end.x, y: end.y, scale: end.scale, opacity: b ? 1 : 0 } : { x: 0, y: 0, scale: 1, opacity: 1 }}
      transition={
        leaving
          ? { duration: leave * scale, ease: bezier(leaveCurve) }
          : { duration: rise * scale, ease: bezier(riseCurve), opacity: { duration: (calm ? leave : rise / 4) * scale } }
      }
      onAnimationComplete={gone}
      data-testid="played-pop"
    >
      {/* anim: played */}
      <motion.div
        className="effect-label"
        initial={{ opacity: 1 }}
        animate={{ opacity: leaving ? 0 : 1 }}
        transition={{ duration: (leave / 2) * scale }}
      >
        <BotText text={t('effect.plays', { player: who })} />
      </motion.div>
      <Card cardRef={card} size="zoom" />
    </motion.div>
  );
}

function Popup({ at, text, tone, playing }: { at: string[]; text: string; tone: 'good' | 'bad'; playing: Playing }) {
  const [point] = useState(() => zoneCenter(at));
  useSkip(!point, playing.done);
  return point && <FloatText at={point} text={text} tone={tone} time={feel.popup.time * playing.scale} done={playing.done} />;
}

// FloatText is a short text that shows at a point, rises and fades over
// time. With late it waits first: it starts at, is in at and fades from
// these parts of time. With less motion it does not rise.
function FloatText({
  at,
  text,
  tone,
  time,
  late,
  done,
}: {
  at: Point;
  text: string;
  tone: 'good' | 'bad';
  time: number;
  late?: [starts: number, shown: number, fades: number];
  done?: () => void;
}) {
  const [calm] = useState(reducedMotion);
  if (calm) {
    const delay = time * (late?.[0] ?? 0);
    return (
      // anim: popup
      <CalmFade className={`effect-popup effect-${tone}`} style={{ left: at.x, top: at.y }} seconds={time - delay} delay={delay} done={done}>
        {text}
      </CalmFade>
    );
  }
  const wait = late ? [0] : [];
  return (
    // anim: popup
    <motion.div
      className={`effect-popup effect-${tone}`}
      style={{ left: at.x, top: at.y }}
      initial={{ opacity: 0, y: 0 }}
      animate={{ opacity: [...wait, 0, 1, 1, 0], y: [...wait, 0, -12, -24, -32] }}
      transition={{ duration: time, ...(late ? { times: [0, ...late, 1] } : {}) }}
      onAnimationComplete={done}
    >
      {text}
    </motion.div>
  );
}

// ChangedDie shows a roll change (15.76): the die spins in with its old
// value, a shot flies to it from the card that changes it, and it turns
// to the new value. Without an old value it shows the new one only. With
// less motion the die fades in and out where it is and its face changes
// at the same time; the shot glows on the card and does not fly.
function ChangedDie({
  value,
  old,
  source,
  label,
  player,
  image,
  playing,
}: {
  value: number;
  old: number | undefined;
  source: string[] | undefined;
  label: string;
  player: number;
  image: string;
  playing: Playing;
}) {
  const d = feel.die;
  const total = d.time * playing.scale;
  const fly = total * d.shot;
  const shotIn = d.in / d.shot;
  const [face, setFace] = useState(old ?? value);
  const [calm] = useState(reducedMotion);
  const dieRef = useRef<HTMLDivElement>(null);
  const [shot, setShot] = useState<{ a: Point; b: Point } | null>(null);
  useEffect(() => {
    const el = dieRef.current;
    const a = source ? zoneCenter(source) : null;
    if (a) {
      setShot({ a, b: el ? centerOf(el.getBoundingClientRect()) : a });
    }
    const turn = window.setTimeout(() => {
      setFace(value);
    }, feel.die.face * total * 1000);
    return () => {
      window.clearTimeout(turn);
    };
  }, [source, value, total]);
  const die = <Die value={face} image={image} />;
  return (
    <>
      <div className="effect-center">
        {calm ? (
          // anim: dice
          <CalmFade seconds={total} done={playing.done} data-testid="changed-die" data-face={face}>
            {die}
          </CalmFade>
        ) : (
          // anim: dice
          <motion.div
            ref={dieRef}
            initial={{ opacity: 0, scale: 0.4, rotate: -180 }}
            animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1, 1, 1.15, 1, 1], rotate: [-180, 0, 0, 360, 360] }}
            transition={{
              opacity: { duration: total, times: [0, d.in, d.fade, 1] },
              scale: { duration: total, times: [0, d.in, d.shot, d.face, d.still, 1] },
              rotate: { duration: total, times: [0, d.in, d.shot, d.still, 1] },
            }}
            onAnimationComplete={playing.done}
            data-testid="changed-die"
            data-face={face}
          >
            {die}
          </motion.div>
        )}
        {label && (
          <div className="effect-label" style={{ color: playerColor(player) }}>
            <BotText text={label} />
          </div>
        )}
      </div>
      {shot && calm && (
        // anim: roll-shot
        <CalmFade className="effect-shot effect-shot-roll" style={{ left: shot.a.x, top: shot.a.y }} seconds={fly} data-testid="roll-shot" />
      )}
      {shot && !calm && (
        // anim: roll-shot
        <motion.div
          className="effect-shot effect-shot-roll"
          style={{ left: shot.a.x, top: shot.a.y }}
          initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
          animate={{ x: [0, 0, shot.b.x - shot.a.x], y: [0, 0, shot.b.y - shot.a.y], scale: [0.4, 1, 1.2], opacity: [0, 1, 1, 0] }}
          transition={{
            duration: fly,
            times: [0, shotIn, 1],
            ease: bezier(d.shotCurve),
            opacity: { duration: fly, times: [0, shotIn, d.shotFade, 1] },
          }}
          data-testid="roll-shot"
        />
      )}
    </>
  );
}

// coinAt is the coin counter of a player's zone, else the zone's
// centre (15.75).
function coinAt(zones: string[]): Point | null {
  const el = firstZone(zones);
  return el && centerOf((el.querySelector('.coin') ?? el).getBoundingClientRect());
}

// CentsFlight shows cents changing hands, taken (15.75) or given (28.4,
// ADR 041): "−N¢" rises on the payer's coins, up to look.coins coins fly
// from them one after another, and the receiver's text rises as the last
// one lands. Both coin counters are found the same way, the own big one
// and an opponent's small one (coinAt). With less motion no coin flies:
// the two texts tell who lost the cents and who got them.
function CentsFlight({
  from,
  to,
  amount,
  look,
  text,
  playing,
}: {
  from: string[];
  to: string[];
  amount: number;
  look: typeof feel.steal | typeof feel.give;
  text: string;
  playing: Playing;
}) {
  const [path] = useState(() => ({ a: coinAt(from), b: coinAt(to) }));
  const [calm] = useState(reducedMotion);
  useSkip(!path.a || !path.b, playing.done);
  if (!path.a || !path.b) {
    return null;
  }
  const { a, b } = path;
  const { scale, done } = playing;
  const { time, coins, gap, fly, lift, grow, coinFade, textIn, textFade, curve } = look;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const n = Math.min(amount, coins);
  // The last coin lands at this part of the time.
  const landed = Math.min(textFade, ((n - 1) * gap + fly) / time);
  return (
    <>
      <FloatText at={a} text={`−${String(amount)}¢`} tone="bad" time={feel.popup.time * scale} />
      {Array.from({ length: calm ? 0 : n }, (_, i) => {
        const timing = { duration: fly * scale, delay: i * gap * scale };
        return (
          // anim: cents-flight
          <motion.div
            // A coin's place in the row never changes.
            key={i}
            className="effect-coin"
            style={{ left: a.x, top: a.y }}
            initial={{ x: 0, y: 0, scale: 1, opacity: 0 }}
            animate={{ x: [0, dx / 2, dx], y: [0, dy / 2 - lift, dy], scale: [1, grow, 1], opacity: [1, 1, 0] }}
            transition={{ ...timing, ease: bezier(curve), opacity: { ...timing, times: [0, coinFade, 1] } }}
            data-testid="cents-coin"
          >
            <Coin />
          </motion.div>
        );
      })}
      <FloatText at={b} text={text} tone="good" time={time * scale} late={[landed, landed + textIn, textFade]} done={done} />
    </>
  );
}

// When the die lands, bounces and lands again, as parts of the throw.
const landings = feel.throw.lands;

// fall is the thrown die's path (15.62, V-17): it falls from above the
// screen, bounces twice, lies still, then fades.
const fall: Keyframe[] = [
  { offset: 0, transform: 'translateY(-60vh)', opacity: 0, easing: curves.easeIn },
  { offset: 0.05, opacity: 1, easing: curves.easeIn },
  { offset: landings[0], transform: 'translateY(0)', easing: curves.easeOut },
  { offset: 0.39, transform: `translateY(${rem(-70)})`, easing: curves.easeIn },
  { offset: landings[1], transform: 'translateY(0)', easing: curves.easeOut },
  { offset: 0.56, transform: `translateY(${rem(-16)})`, easing: curves.easeIn },
  { offset: feel.throw.still, transform: 'translateY(0)' },
  { offset: feel.throw.fade, transform: 'translateY(0)', opacity: 1 },
  { offset: 1, transform: 'translateY(0)', opacity: 0 },
];

// tumble turns the cube as it falls (15.69): fast in the air, slower at
// each bounce, then at rest with the value on top, seen from above with
// two sides showing (15.82).
const rest = 'rotateX(-58deg) rotateY(-28deg) rotateZ(0deg)';
const tumble: Keyframe[] = [
  { offset: 0, transform: 'rotateX(740deg) rotateY(-560deg) rotateZ(150deg)', easing: curves.linear },
  { offset: landings[0], transform: 'rotateX(200deg) rotateY(-170deg) rotateZ(40deg)', easing: curves.easeOut },
  { offset: landings[1], transform: 'rotateX(-30deg) rotateY(-55deg) rotateZ(8deg)', easing: curves.easeOut },
  { offset: feel.throw.still, transform: rest },
  { offset: 1, transform: rest },
];

// shadow is the die's shadow on the table: small and faint while the
// die is high, full where it lands.
const shadow: Keyframe[] = [
  { offset: 0, transform: 'scale(0.3)', opacity: 0, easing: curves.easeIn },
  { offset: landings[0], transform: 'scale(1)', opacity: 0.6, easing: curves.easeOut },
  { offset: 0.39, transform: 'scale(0.75)', opacity: 0.35, easing: curves.easeIn },
  { offset: landings[1], transform: 'scale(1)', opacity: 0.6 },
  { offset: feel.throw.fade, transform: 'scale(1)', opacity: 0.6 },
  { offset: 1, transform: 'scale(1)', opacity: 0 },
];

// The label shows once the die has landed.
const labelIn: Keyframe[] = [
  { offset: 0, opacity: 0 },
  { offset: landings[0], opacity: 0 },
  { offset: feel.throw.label, opacity: 1 },
  { offset: feel.throw.fade, opacity: 1 },
  { offset: 1, opacity: 0 },
];

// lieStill lays a spot's die and shadow as they lie after a throw.
function lieStill(spot: Element): void {
  const set = (part: string, name: string, value: string) => {
    spot.querySelector<HTMLElement>(part)?.style.setProperty(name, value);
  };
  set('.effect-thrown', 'opacity', '1');
  set('.die-cube', 'transform', rest);
  set('.effect-thrown-shadow', 'opacity', '0.6');
}

// ThrownDie throws a fresh roll's die: a cube falls, bounces and tumbles
// to the engine's value (15.62, 15.69), and clatters as it first lands.
// A roll of several dice throws them all side by side, at small uneven
// gaps, and each die clatters as it lands (19.39). Its label says the value all
// along, so the result never differs from the engine. Web Animations on
// transform and opacity only (ADR 002); scale follows the animation
// speed (ST-05). With less motion each die fades in where it lands, at
// rest, and is there in full as it clatters.
function ThrownDie({ values, label, image, playing }: { values: number[]; label: string; image: string; playing: Playing }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const { scale, done } = playing;
  const count = values.length;
  useEffect(() => {
    const spots = [...(rowRef.current?.children ?? [])];
    const delays = diceDelays(spots.length);
    const ms = feel.throw.time * 1000 * scale;
    const start = performance.now();
    const calm = reducedMotion();
    const parts: (Animation | undefined)[] = [];
    spots.forEach((spot, i) => {
      const delay = (delays.at(i) ?? 0) * ms;
      const timing = { duration: ms, delay, fill: 'both' } as const;
      if (calm) {
        lieStill(spot);
      }
      const a = calm
        ? // anim: dice-throw
          calmFade(spot, ms / 1000, { delay: delay / 1000, enter: (landings[0] * ms) / 1000 })
        : // anim: dice-throw
          spot.querySelector('.effect-thrown')?.animate(fall, timing);
      if (a && i === spots.length - 1) {
        a.onfinish = done;
      }
      parts.push(a);
      if (!calm) {
        // anim: dice-throw
        parts.push(spot.querySelector('.die-cube')?.animate(tumble, timing), spot.querySelector('.effect-thrown-shadow')?.animate(shadow, timing));
      }
    });
    // anim: dice-throw
    parts.push(wordsRef.current?.animate(labelIn, { duration: ms, fill: 'forwards' }));
    // Each die clatters as it first lands, one after another.
    const lands = delays.map((at) => (at + landings[0]) * ms);
    let heard = 0;
    const clatter = window.setInterval(() => {
      const now = performance.now() - start;
      while (heard < lands.length && (lands.at(heard) ?? 0) <= now) {
        playSound('diceRoll');
        heard++;
      }
      if (heard >= lands.length) {
        window.clearInterval(clatter);
      }
    }, 15);
    return () => {
      for (const p of parts) {
        p?.cancel();
      }
      window.clearInterval(clatter);
    };
  }, [count, scale, done]);
  return (
    <div className="effect-center">
      <div ref={rowRef} className="effect-throw-row">
        {values.map((value, i) => (
          // The dice keep their order while they fall.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <div key={i} className="effect-throw-spot">
            <div className="effect-thrown-shadow" />
            <div className="effect-thrown" data-testid="thrown-die">
              <DieCube value={value} image={image} />
            </div>
          </div>
        ))}
      </div>
      {label && (
        <div ref={wordsRef} className="effect-label">
          <BotText text={label} />
        </div>
      )}
    </div>
  );
}
