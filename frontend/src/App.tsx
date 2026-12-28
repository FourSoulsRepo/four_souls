import { lazy, Suspense, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Boundary } from './components/Boundary';
import { CardZoom } from './components/CardZoom';
import { CloseAskOverlay, NoticeOverlay } from './components/Overlays';
import { Effects } from './components/Effects';
import { Sky } from './components/Sky';
import { CrashScreen } from './screens/CrashScreen';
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
import { report } from './report';
import { onSky } from './sky';
import { checkConnection, useApp, type Screen as ScreenName } from './store';
import { onReturn } from './store/connectionWatch';

// CardGallery is a test screen (FR-37): a release build drops the import,
// and the build checks it (leftovers.ts).
const CardGallery = __TEST_HOOKS__ ? lazy(async () => ({ default: (await import('./screens/CardGallery')).CardGallery })) : null;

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

  // After a sleep or a change of network the connection may be dead.
  useEffect(() => onReturn(checkConnection), []);

  return (
    <>
      <Boundary failed={logged('sky')}>{onSky(screen) && <Sky />}</Boundary>
      {/* The effects go with their table: none plays over the crash screen. */}
      <Crashable of={screen}>
        <Screen screen={screen} onSplashDone={showMenu} />
        <SafeEffects />
        <SafeZoom />
      </Crashable>
      <NoticeOverlay />
      <CloseAskOverlay />
    </>
  );
}

// logged tells the log which part failed.
function logged(where: string): (error: unknown, stack: string) => void {
  return (error, stack) => {
    report(where, error, stack);
  };
}

// Crashable shows the crash screen when what it holds fails to draw.
export function Crashable({ of, children }: { of?: unknown; children: ReactNode }) {
  return (
    <Boundary of={of} failed={logged('screen')} fallback={(error, again) => <CrashScreen error={error} again={again} />}>
      {children}
    </Boundary>
  );
}

// SafeEffects: an effect that fails to draw ends at once, and what it
// left goes, so playback and the next effect go on.
function SafeEffects() {
  const of = useApp((s) => `${String(s.playing?.key)} ${String(s.big?.key)} ${String(s.placed.length)}`);
  return (
    <Boundary
      of={of}
      failed={(error, stack) => {
        report('effects', error, stack);
        useApp.setState({ big: null, placed: [] });
        useApp.getState().playing?.done();
      }}
    >
      <Effects />
    </Boundary>
  );
}

// SafeZoom: a zoom that fails to draw closes; the next one may do.
function SafeZoom() {
  const zoom = useApp((s) => s.zoom);
  return (
    <Boundary
      of={zoom}
      failed={(error, stack) => {
        report('zoom', error, stack);
        useApp.getState().setZoom(null);
      }}
    >
      <CardZoom />
    </Boundary>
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
      return (
        CardGallery && (
          <Suspense>
            <CardGallery />
          </Suspense>
        )
      );
    case 'update':
      return <UpdateScreen />;
    case 'records':
      return <RecordsScreen />;
    case 'learn':
      return <LearnScreen />;
  }
}
