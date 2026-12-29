// A new turn's banner (20.8, ADR 027 "Turn start"). It lives in the
// effect layer of its own (lunge.ts), so it outlives its effect:
// playback goes on after feel.turn.wait, and the turn's draw plays
// while the banner still shows. It is visual only: it takes no pointer
// and locks nothing; the buttons below stay live. The viewer's own turn
// plays the turn-start sound as it shows (20.17).
import { curves, feel } from '../feel';
import { botLead, namePieces, type SeatMark } from '../lobby';
import { reducedMotion } from '../motionPref';
import { playSound } from '../sounds';
import { botLook, botPaths } from './BotIcon';
import { later, layer } from './lunge';

// turnFrames are the banner's keyframes over its life: it fades in as
// it grows to full size, punches down a little, holds, then shrinks and
// fades. With less motion it only fades in and out.
export function turnFrames(calm: boolean): Keyframe[] {
  const { grow, from, punch, punchTime, hide, out, curve } = feel.turn;
  const total = hide + out;
  const k = (s: number) => `scale(${String(calm ? 1 : s)})`;
  return [
    { offset: 0, transform: k(from), opacity: 0, easing: curve },
    { offset: grow / total, transform: k(1), opacity: 1, easing: curve },
    { offset: (grow + punchTime) / total, transform: k(punch), opacity: 1, easing: curves.linear },
    { offset: hide / total, transform: k(punch), opacity: 1, easing: curve },
    { offset: 1, transform: k(from), opacity: 0 },
  ];
}

// botLine fills the label with the text, its level's robot before each
// bot's name in it (seatMarks, 23.12), as BotText draws it.
function botLine(label: HTMLElement, text: string, marks: readonly SeatMark[]): void {
  for (const p of namePieces(text, marks)) {
    if (!p.bot) {
      label.append(p.text);
      continue;
    }
    const name = document.createElement('span');
    name.className = 'bot-name';
    const lead = document.createElement('span');
    lead.className = 'bot-lead';
    const [first, rest] = botLead(p.text);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'bot-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.dataset.testid = 'bot-icon';
    svg.dataset.level = botLook(p.bot);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', botPaths[botLook(p.bot)]);
    svg.append(path);
    lead.append(svg, first);
    name.append(lead, rest);
    label.append(name);
  }
}

// turnBanner shows the banner and calls done after feel.turn.wait. A
// banner still on screen from a turn before goes at once. marks are the
// table's seat names (seatMarks).
export function turnBanner(text: string, marks: readonly SeatMark[], own: boolean, scale: number, done: () => void): void {
  const host = layer();
  for (const old of host.querySelectorAll('.effect-turn')) {
    old.remove();
  }
  const box = document.createElement('div');
  box.className = 'effect-turn';
  box.dataset.testid = 'turn-banner';
  const label = document.createElement('div');
  label.className = 'effect-banner effect-turn-text';
  botLine(label, text, marks);
  box.append(label);
  host.append(box);
  if (own) {
    playSound('turnStart');
  }
  const { hide, out, wait } = feel.turn;
  // anim: turn-banner
  const a = label.animate(turnFrames(reducedMotion()), { duration: (hide + out) * 1000 * scale, fill: 'forwards', id: 'turn-banner' });
  const end = () => {
    box.remove();
  };
  a.onfinish = end;
  a.oncancel = end;
  later(done, wait * 1000 * scale);
}
