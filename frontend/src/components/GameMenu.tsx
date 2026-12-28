import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { tableBlocked } from '../modal';
import { SettingsForm } from '../screens/SettingsScreen';
import { useApp } from '../store';
import { Ask, Overlay, type AskButton } from './Overlay';

// GameMenu is the in-game menu: the host may save the game to continue
// later (N-11), or end it for everyone after a confirm step (19.84);
// anyone may leave or change the settings (ST-11, 18.19). Esc goes one
// level up: settings or the end question back to the menu, the menu
// closed (19.252).
export function GameMenu({ host }: { host: boolean }) {
  const saveGame = useApp((s) => s.saveGame);
  const endGame = useApp((s) => s.endGame);
  const quit = useApp((s) => s.quit);
  const [open, setOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [settings, setSettings] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Closed, the menu gives the focus back to its button, a new one.
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current && !open && !tableBlocked()) {
      buttonRef.current?.focus();
    }
    openedRef.current = open;
  }, [open]);
  // The right column's seat name keeps clear of this button by its width
  // (PlayerArea.css, --game-menu-width), which a translation changes (19.200).
  // The last width stays while the menu is open.
  useLayoutEffect(() => {
    const b = buttonRef.current;
    if (!b) {
      return;
    }
    const measure = () => {
      document.documentElement.style.setProperty('--game-menu-width', `${String(b.offsetWidth)}px`);
    };
    measure();
    // The game font loads late and changes the button size.
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    watch?.observe(b);
    return () => {
      watch?.disconnect();
    };
  }, [open]);
  if (!open) {
    return (
      <button
        ref={buttonRef}
        type="button"
        className="cut-button game-menu-button"
        data-tour="game-menu"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t('game_menu.button')}
      </button>
    );
  }
  const close = () => {
    setOpen(false);
  };
  // Esc is that level's Back or Cancel, nothing saved. Each level is a
  // window of its own (key).
  if (settings) {
    const back = () => {
      setSettings(false);
    };
    return (
      <Overlay key="settings" label={t('settings.title')} layer="game-menu" keys={{ escape: back }}>
        <div className="screen game-settings">
          <h2>{t('settings.title')}</h2>
          <SettingsForm inGame onBack={back} />
        </div>
      </Overlay>
    );
  }
  if (ending) {
    const back = () => {
      setEnding(false);
    };
    return (
      <Ask
        key="ending"
        label={t('game_menu.label')}
        layer="game-menu"
        title={t('game_menu.end_title')}
        keys={{ escape: back }}
        buttons={[
          {
            text: t('game_menu.end'),
            look: 'primary',
            act: () => {
              setOpen(false);
              setEnding(false);
              endGame();
            },
          },
          { text: t('game_menu.back'), act: back },
        ]}
      >
        <p className="muted">{t('game_menu.end_hint')}</p>
      </Ask>
    );
  }
  const hosts: AskButton[] = [
    {
      text: t('game_menu.save'),
      look: 'primary',
      act: () => {
        setOpen(false);
        saveGame();
      },
    },
    {
      text: t('game_menu.end'),
      act: () => {
        setEnding(true);
      },
    },
  ];
  return (
    <Ask
      key="menu"
      label={t('game_menu.label')}
      layer="game-menu"
      title={t('game_menu.title')}
      keys={{ escape: close }}
      buttons={[
        ...(host ? hosts : []),
        {
          text: t('game_menu.settings'),
          act: () => {
            setSettings(true);
          },
        },
        {
          text: t('game_menu.leave'),
          act: () => {
            void quit();
          },
        },
        { text: t('game_menu.cancel'), act: close },
      ]}
    >
      {host && <p className="muted">{t('game_menu.save_hint')}</p>}
    </Ask>
  );
}
