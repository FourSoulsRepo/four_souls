import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { SettingsForm } from '../screens/SettingsScreen';
import { useApp } from '../store';
import './Overlays.css';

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
  const boxRef = useRef<HTMLDivElement>(null);
  // Focus stays in the open menu, at every level: its keys are its own,
  // and the table's (an aim's Esc, B, A, E) leave a dialog alone (19.252).
  useEffect(() => {
    if (open && !boxRef.current?.contains(document.activeElement)) {
      boxRef.current?.focus();
    }
  }, [open, settings, ending]);
  // up is Esc: the same as that level's Back or Cancel, nothing saved.
  // It stops here: a card's action menu under it stays open.
  const up = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.repeat) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (settings) {
      setSettings(false);
    } else if (ending) {
      setEnding(false);
    } else {
      setOpen(false);
    }
  };
  // The right column's seat name keeps clear of this button by its width
  // (Table.css, --game-menu-width), which a translation changes (19.200).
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
        className="game-menu-button"
        data-tour="game-menu"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t('game_menu.button')}
      </button>
    );
  }
  if (settings) {
    return (
      <div ref={boxRef} className="overlay game-menu-overlay" role="dialog" tabIndex={-1} onKeyDown={up} aria-label={t('settings.title')}>
        <div className="screen game-settings">
          <h2>{t('settings.title')}</h2>
          <SettingsForm
            inGame
            onBack={() => {
              setSettings(false);
            }}
          />
        </div>
      </div>
    );
  }
  if (ending) {
    return (
      <div ref={boxRef} className="overlay game-menu-overlay" role="dialog" tabIndex={-1} onKeyDown={up} aria-label={t('game_menu.label')}>
        <div className="overlay-box">
          <h2>{t('game_menu.end_title')}</h2>
          <p className="muted">{t('game_menu.end_hint')}</p>
          <div className="overlay-buttons">
            <button
              type="button"
              className="primary"
              onClick={() => {
                setOpen(false);
                setEnding(false);
                endGame();
              }}
            >
              {t('game_menu.end')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEnding(false);
              }}
            >
              {t('game_menu.back')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div ref={boxRef} className="overlay game-menu-overlay" role="dialog" tabIndex={-1} onKeyDown={up} aria-label={t('game_menu.label')}>
      <div className="overlay-box">
        <h2>{t('game_menu.title')}</h2>
        {host && <p className="muted">{t('game_menu.save_hint')}</p>}
        <div className="overlay-buttons">
          {host && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                setOpen(false);
                saveGame();
              }}
            >
              {t('game_menu.save')}
            </button>
          )}
          {host && (
            <button
              type="button"
              onClick={() => {
                setEnding(true);
              }}
            >
              {t('game_menu.end')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSettings(true);
            }}
          >
            {t('game_menu.settings')}
          </button>
          <button
            type="button"
            onClick={() => {
              void quit();
            }}
          >
            {t('game_menu.leave')}
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t('game_menu.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
