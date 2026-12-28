import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { getVersions, quitApp, type Versions } from '../bridge';
import { feel } from '../feel';
import { t } from '../i18n';
import { useEscape } from '../keys';
import { motionScale, reducedMotion } from '../motionPref';
import { useApp } from '../store';
import './MainMenu.css';

// The main menu: Play opens LAN, Online and Learn to play in place,
// under itself (M-03, M-06).
export function MainMenu() {
  const [versions, setVersions] = useState<Versions | null>(null);
  const show = useApp((s) => s.show);
  const openPath = useApp((s) => s.openPath);
  const open = useApp((s) => s.playOpen);
  const setOpen = useApp((s) => s.setPlayOpen);
  const scale = useApp(motionScale);
  // With less motion the Play group fades, and the buttons below it are
  // at their place at once.
  const tall = (height: number | string) => (reducedMotion() ? {} : { height });

  const rejoinable = useApp((s) => s.rejoinable);
  const rejoin = useApp((s) => s.rejoin);
  const checkRejoin = useApp((s) => s.checkRejoin);
  const seat = useApp((s) => s.settings.rejoin.token);

  useEffect(() => {
    getVersions().then(setVersions, () => {
      setVersions(null);
    });
  }, []);

  useEscape(() => {
    setOpen(false);
  });

  // Is the game this app left still on? Never waits: the menu shows
  // at once, the button when the answer comes.
  useEffect(() => {
    void checkRejoin();
  }, [checkRejoin, seat]);

  // The menu shows once its title and fonts are final: it is centred,
  // and a title or button that changed size after it showed moved the
  // buttons under the pointer (19.49, 19.118).
  const banner = useBanner();
  const fonts = useFontsLoaded();
  const ready = banner !== null && fonts;
  const [nav, height] = useOpenHeight(ready);

  return (
    <div className={ready ? 'menu' : 'menu unready'}>
      <Title banner={banner ?? ''} />
      <nav className="menu-buttons" ref={nav} style={{ height }}>
        <button
          type="button"
          className="cut-button"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {t('menu.play')}
        </button>
        <AnimatePresence initial={false}>
          {open && (
            // anim: menu-group
            <motion.div
              key="play"
              className="menu-group"
              role="group"
              aria-label={t('menu.play')}
              initial={scale > 0 ? { ...tall(0), opacity: 0 } : false}
              animate={{ ...tall('auto'), opacity: 1 }}
              exit={{ ...tall(0), opacity: 0 }}
              transition={{ duration: feel.menu.time * scale }}
            >
              <div className="menu-group-buttons">
              <button
                type="button"
                className="cut-button"
                onClick={() => {
                  openPath('lan');
                }}
              >
                {t('menu.lan')}
              </button>
              <button
                type="button"
                className="cut-button"
                onClick={() => {
                  openPath('online');
                }}
              >
                {t('menu.online')}
              </button>
              <button
                type="button"
                className="cut-button"
                onClick={() => {
                  show('learn');
                }}
              >
                {t('menu.learn')}
              </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            show('records');
          }}
        >
          {t('menu.records')}
        </button>
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            show('settings');
          }}
        >
          {t('menu.settings')}
        </button>
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            show('update');
          }}
        >
          {t('menu.update')}
        </button>
        <button type="button" className="cut-button" onClick={quitApp}>
          {t('menu.exit')}
        </button>
      </nav>
      {rejoinable && (
        // In the corner: the menu is centred, and a button that came
        // with the answer moved the others under the pointer (19.49).
        <div className="menu-buttons menu-rejoin">
          <button
            type="button"
            className="cut-button primary"
            onClick={() => {
              void rejoin();
            }}
          >
            {t('menu.rejoin', { game: rejoinLabel(rejoinable) })}
          </button>
        </div>
      )}
      {versions && (
        <div className="menu-versions">
          {t('menu.versions', { app: versions.app, engine: versions.engine })}
        </div>
      )}
    </div>
  );
}

// rejoinLabel names the game to rejoin and how it was joined (M-05).
function rejoinLabel(r: { host: string; via: '' | 'lan' | 'online' }): string {
  const game = r.host ? t('menu.rejoin_host', { host: r.host }) : t('menu.rejoin_yours');
  return r.via ? `${game} · ${r.via === 'lan' ? t('menu.lan') : t('menu.online')}` : game;
}

// playGroup is how many buttons the Play group holds.
const playGroup = 3;

// useOpenHeight is the menu's height with the Play group open, kept
// while it is closed too: the menu is centred, so a menu that grew
// moved Play and the title up, and the room keeps Exit on screen. The
// group's buttons are as tall as the others. It measures again when the
// menu becomes ready, before it shows: the observer's answer to the
// game font came a frame after it (19.118).
function useOpenHeight(ready: boolean): [RefObject<HTMLElement | null>, number | undefined] {
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) {
      return;
    }
    const buttons = [...nav.children].filter((c): c is HTMLElement => c instanceof HTMLButtonElement);
    const measure = () => {
      const gap = parseFloat(getComputedStyle(nav).rowGap) || 0;
      const sizes = buttons.map(boxHeight);
      const each = Math.max(...sizes);
      const closed = sizes.reduce((h, b) => h + b, 0) + gap * (buttons.length - 1);
      setHeight(closed + playGroup * (each + gap));
    };
    measure();
    // The game font loads late and changes the button size.
    const watch = new ResizeObserver(measure);
    for (const b of buttons) {
      watch.observe(b);
    }
    return () => {
      watch.disconnect();
    };
  }, [ready]);
  return [ref, height];
}

// boxHeight is an element's laid-out height, in fractions of a pixel:
// offsetHeight rounds it, and the bounding box grows with the tilt.
function boxHeight(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  const sides = ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width'];
  const extra = cs.boxSizing === 'border-box' ? 0 : sides.reduce((h, k) => h + parseFloat(cs.getPropertyValue(k)), 0);
  return parseFloat(cs.height) + extra;
}

// bannerWait is how long the menu waits for the banner before it shows
// the text title instead, in milliseconds.
const bannerWait = 3000;

// useBanner is the banner image once it has loaded, '' for the text
// title (no private images, a failed load, or one slower than
// bannerWait), and null while that is not known yet.
function useBanner(): string | null {
  const image = useApp((s) => s.icons.banner);
  const [banner, setBanner] = useState<{ image: string; shown: string } | null>(null);
  useEffect(() => {
    if (image === '') {
      return;
    }
    let done = false;
    const decide = (shown: string) => {
      if (!done) {
        done = true;
        setBanner({ image, shown });
      }
    };
    const img = new Image();
    img.onload = () => {
      decide(image);
    };
    img.onerror = () => {
      decide('');
    };
    const timer = setTimeout(() => {
      decide('');
    }, bannerWait);
    img.src = image;
    return () => {
      done = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
  }, [image]);
  if (image === '') {
    return '';
  }
  return banner?.image === image ? banner.shown : null;
}

// useFontsLoaded: the fonts the page uses have loaded or failed. The
// game font changes the buttons' size when it comes.
function useFontsLoaded(): boolean {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => {
      if (live) {
        setLoaded(true);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return loaded;
}

// Title is the foursouls.ru banner (15.41), or the text title without the
// private images or when the banner fails to load (useBanner).
function Title({ banner }: { banner: string }) {
  if (banner === '') {
    return <h1>{t('app.title')}</h1>;
  }
  return (
    <h1 className="menu-banner">
      <img src={banner} alt={t('app.title')} draggable={false} />
    </h1>
  );
}
