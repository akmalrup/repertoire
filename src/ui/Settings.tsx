import { store, useStore, AUTOPLAY_SPEEDS, type Settings as S } from '../progress/store';
import { sounds, SOUND_OPTIONS, type SoundPrefs } from '../audio/sounds';
import { Icon } from './bits';

type SoundKind = keyof SoundPrefs;

const SOUND_ROWS: { kind: SoundKind; label: string }[] = [
  { kind: 'move', label: 'Piece move' },
  { kind: 'correct', label: 'Correct move' },
  { kind: 'wrong', label: 'Wrong move' },
];

const SPEED_LABELS = ['Fast', 'Normal', 'Slow'];

export function Settings({ onClose }: { onClose: () => void }) {
  const st = useStore((s) => s.settings);
  const set = (patch: Partial<S>) => store.set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const pickSound = (kind: SoundKind, id: string) => {
    set({ sounds: { ...st.sounds, [kind]: id } });
    sounds.preview(kind, id);
  };

  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Settings</h2><button className="icon-btn" onClick={onClose}><Icon name="x" /></button></div>

        <h3 className="settings-group">Training</h3>
        <div className="field">
          <label>When you play a wrong move</label>
          <div className="seg-choice">
            <button className={st.mistakePolicy === 'restart' ? 'on' : ''} onClick={() => set({ mistakePolicy: 'restart' })}>Restart the part</button>
            <button className={st.mistakePolicy === 'retry' ? 'on' : ''} onClick={() => set({ mistakePolicy: 'retry' })}>Retry the move</button>
          </div>
          <p className="hint">
            {st.mistakePolicy === 'restart'
              ? 'Lines are learned a few moves at a time. A mistake shows the correct move, then the part replays until you get it right.'
              : 'The whole line is shown at once. A mistake lets you try again from the same position.'}
          </p>
        </div>
        {st.mistakePolicy === 'restart' && (
          <div className="field">
            <label>Moves per part</label>
            <div className="seg-choice">
              {[[0, 'Auto'], [3, '3'], [4, '4'], [6, '6'], [99, 'Whole line']].map(([v, l]) => (
                <button key={v} className={st.sectionSize === v ? 'on' : ''} onClick={() => set({ sectionSize: v as number })}>{l}</button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label>Mistakes before the move is revealed</label>
          <div className="seg-choice">
            {[1, 2, 3, 5].map((n) => <button key={n} className={st.strikes === n ? 'on' : ''} onClick={() => set({ strikes: n })}>{n}</button>)}
          </div>
        </div>
        <div className="field">
          <label>Opponent move speed</label>
          <div className="seg-choice">
            {AUTOPLAY_SPEEDS.map((v, i) => <button key={v} className={st.autoplayMs === v ? 'on' : ''} onClick={() => set({ autoplayMs: v })}>{SPEED_LABELS[i]}</button>)}
          </div>
        </div>
        <div className="field">
          <label>Daily goal (correct moves)</label>
          <div className="seg-choice">
            {[10, 20, 40, 80].map((n) => <button key={n} className={st.dailyGoal === n ? 'on' : ''} onClick={() => set({ dailyGoal: n })}>{n}</button>)}
          </div>
        </div>

        <h3 className="settings-group">Sound</h3>
        <div className="field">
          <label>Volume</label>
          <div className="row">
            <input type="range" min={0} max={1} step={0.05} value={st.volume} onChange={(e) => set({ volume: Number(e.target.value) })} onMouseUp={() => sounds.move()} />
            <label className="check"><input type="checkbox" checked={st.muted} onChange={(e) => set({ muted: e.target.checked })} /> Mute</label>
          </div>
        </div>
        {SOUND_ROWS.map(({ kind, label }) => (
          <div className="field" key={kind}>
            <label>{label}</label>
            <div className="sound-grid">
              {SOUND_OPTIONS[kind].map((o) => (
                <button key={o.id} className={`sound-opt ${st.sounds[kind] === o.id ? 'on' : ''}`} onClick={() => pickSound(kind, o.id)}>
                  <span className="so-play"><Icon name="play" size={12} /></span>
                  <span className="so-text"><b>{o.label}</b><small>{o.hint}</small></span>
                </button>
              ))}
            </div>
          </div>
        ))}

        <h3 className="settings-group">Look</h3>
        <div className="field">
          <label>Celebrations</label>
          <div className="seg-choice">
            {(['full', 'subtle', 'off'] as const).map((c) => <button key={c} className={st.celebrations === c ? 'on' : ''} onClick={() => set({ celebrations: c })}>{c[0].toUpperCase() + c.slice(1)}</button>)}
          </div>
        </div>
        <div className="field">
          <label>Piece set</label>
          <div className="seg-choice">
            <button className={st.pieceSet === 'cburnett' ? 'on' : ''} onClick={() => set({ pieceSet: 'cburnett' })}>Classic</button>
            <button className={st.pieceSet === 'custom' ? 'on' : ''} onClick={() => set({ pieceSet: 'custom' })}>Custom</button>
          </div>
          <p className="hint">Custom uses SVGs you place in <code>public/pieces/custom/</code> named wK.svg, wQ.svg, and so on through bP.svg.</p>
        </div>
        <div className="field danger">
          <button className="btn ghost sm" onClick={() => { if (confirm('Reset all progress, XP and review cards? This cannot be undone.')) store.reset(); }}>Reset progress</button>
        </div>
      </div>
    </div>
  );
}
