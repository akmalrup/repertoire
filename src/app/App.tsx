import { useEffect, useState } from 'react';
import { Home } from '../ui/Home';
import { Trainer } from '../trainer/Trainer';
import { Settings } from '../ui/Settings';
import { useStore } from '../progress/store';
import { setSoundPrefs, setVolume, unlockAudio } from '../audio/sounds';
import type { Mode } from '../trainer/machine';

type Route = { page: 'home' } | { page: 'trainer'; openingId?: string; variationId?: string; mode: Mode; key: number };

export function App() {
  const [route, setRoute] = useState<Route>({ page: 'home' });
  const [settings, setSettings] = useState(false);
  const st = useStore((s) => s.settings);

  useEffect(() => { setVolume(st.volume, st.muted); }, [st.volume, st.muted]);
  useEffect(() => { setSoundPrefs(st.sounds); }, [st.sounds]);
  useEffect(() => {
    const u = () => unlockAudio();
    window.addEventListener('pointerdown', u, { once: true });
    window.addEventListener('keydown', u, { once: true });
  }, []);

  return (
    <div className={`app pieces-${st.pieceSet}`}>
      {route.page === 'home' ? (
        <Home
          onOpen={(openingId, variationId) => setRoute({ page: 'trainer', openingId, variationId, mode: 'learn', key: Date.now() })}
          onReview={() => setRoute({ page: 'trainer', mode: 'review', key: Date.now() })}
          onSettings={() => setSettings(true)}
        />
      ) : (
        <Trainer key={route.key} openingId={route.openingId} variationId={route.variationId} mode={route.mode}
          onHome={() => setRoute({ page: 'home' })} onSettings={() => setSettings(true)} />
      )}
      {settings && <Settings onClose={() => setSettings(false)} />}
    </div>
  );
}
