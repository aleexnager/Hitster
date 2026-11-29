import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useCallback, useState } from 'react';
import { GameView } from './components/GameView';
import { stopAudio, unlockAudio } from './components/Player';
import type { GameAction } from './game/types';
import { useHostGame } from './host/useHostGame';
import { GuestRoom, JoinForm } from './screens/Guest';
import { Home } from './screens/Home';
import { Wizard } from './screens/Wizard';

type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'game' }
  | { name: 'join'; code?: string }
  | { name: 'guest'; code: string; playerName: string };

function initialScreen(): Screen {
  const code = new URLSearchParams(location.search).get('join');
  if (code) {
    history.replaceState(null, '', location.pathname);
    return { name: 'join', code };
  }
  return { name: 'home' };
}

export function App() {
  const host = useHostGame();
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const resumable = host.game && host.game.phase !== 'finished';

  // Todas las acciones del anfitrión nacen de un toque: aprovechamos para desbloquear el audio
  const { dispatch } = host;
  const hostDispatch = useCallback(
    (action: GameAction) => {
      unlockAudio();
      dispatch(action);
    },
    [dispatch],
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className="app">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen.name}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ flex: 1, display: 'flex', flexDirection: 'column' }}
          >
            {screen.name === 'home' && (
              <Home
                onCreate={() => setScreen({ name: 'setup' })}
                onJoin={() => setScreen({ name: 'join' })}
                onResume={
                  resumable
                    ? () => {
                        unlockAudio();
                        setScreen({ name: 'game' });
                      }
                    : undefined
                }
              />
            )}
            {screen.name === 'setup' && (
              <Wizard
                host={host}
                onBack={() => setScreen({ name: 'home' })}
                onStart={() => {
                  unlockAudio();
                  host.startGame();
                  setScreen({ name: 'game' });
                }}
              />
            )}
            {screen.name === 'game' && host.game && (
              <GameView
                game={host.game}
                myTeamId={null}
                isHost
                dispatch={hostDispatch}
                onRematch={() => {
                  unlockAudio();
                  host.rematch();
                }}
                onExit={() => {
                  stopAudio();
                  host.endGame();
                  setScreen({ name: 'setup' });
                }}
              />
            )}
            {screen.name === 'join' && (
              <JoinForm
                initialCode={screen.code}
                onBack={() => setScreen({ name: 'home' })}
                onJoin={(code, playerName) => setScreen({ name: 'guest', code, playerName })}
              />
            )}
            {screen.name === 'guest' && <GuestRoom code={screen.code} name={screen.playerName} onLeave={() => setScreen({ name: 'home' })} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
