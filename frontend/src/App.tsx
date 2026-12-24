import { useCallback, useEffect, useRef } from 'react';
import { CardZoom } from './components/CardZoom';
import { CloseAskOverlay, NoticeOverlay } from './components/Overlays';
import { Effects } from './components/Effects';
import { Sky } from './components/Sky';
import { CardGallery } from './screens/CardGallery';
import { GameScreen } from './screens/GameScreen';
import { HostScreen } from './screens/HostScreen';
import { JoinScreen } from './screens/JoinScreen';
import { LearnScreen } from './screens/LearnScreen';
import { MainMenu } from './screens/MainMenu';
import { RecordsScreen } from './screens/RecordsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { Splash } from './screens/Splash';
import { TableScreen } from './screens/TableScreen';
import { UpdateScreen } from './screens/UpdateScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { onCloseAsk, probeVariant } from './bridge';
import { runProbe } from './probe';
import { onSky } from './sky';
import { useApp, type Screen as ScreenName } from './store';

export function App() {
  const screen = useApp((s) => s.screen);
  const show = useApp((s) => s.show);
  // A new language draws every screen again (ADR 021): t() reads it then.
  useApp((s) => s.settings.language);
  const loadingRef = useRef<Promise<void> | null>(null);
  const probingRef = useRef<Promise<string> | null>(null);
  // After the splash: the menu, or the nickname first on the first start
  // (ST-06), or the tutorial offer while the settings hold no answer to it
  // (ADR 043, Decision 6). The settings may still be loading. A --diagnose
  // probe shows the menu itself (ADR 035).
  const showMenu = useCallback(() => {
    void Promise.all([loadingRef.current, probingRef.current]).then(([, variant]) => {
      if (!variant) {
        const { nickname, tutorial_offered: offered } = useApp.getState().settings;
        show(nickname && offered ? 'menu' : 'welcome');
      }
    });
  }, [show]);

  useEffect(() => {
    const settings = useApp.getState().loadSettings();
    const cards = useApp.getState().loadCards();
    loadingRef.current = settings;
    probingRef.current = probeVariant().catch(() => '');
    void probingRef.current.then((variant) => {
      if (variant) {
        void runProbe([settings, cards]);
      }
    });
  }, []);

  // Go asks before the window closes while friends play (35.15).
  useEffect(
    () =>
      onCloseAsk(() => {
        useApp.getState().askClose();
      }),
    [],
  );

  return (
    <>
      {onSky(screen) && <Sky />}
      <Screen screen={screen} onSplashDone={showMenu} />
      <Effects />
      <CardZoom />
      <NoticeOverlay />
      <CloseAskOverlay />
    </>
  );
}

function Screen({ screen, onSplashDone }: { screen: ScreenName; onSplashDone: () => void }) {
  switch (screen) {
    case 'splash':
      return <Splash onDone={onSplashDone} />;
    case 'welcome':
      return <WelcomeScreen />;
    case 'menu':
      return <MainMenu />;
    case 'settings':
      return <SettingsScreen />;
    case 'host':
      return <HostScreen />;
    case 'join':
      return <JoinScreen />;
    case 'table':
      return <TableScreen />;
    case 'game':
      return <GameScreen />;
    case 'cards':
      return <CardGallery />;
    case 'update':
      return <UpdateScreen />;
    case 'records':
      return <RecordsScreen />;
    case 'learn':
      return <LearnScreen />;
  }
}
