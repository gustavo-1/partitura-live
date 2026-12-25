import { guitarSongs } from '../../guitar/songs';
import type { GuitarSong } from '../../guitar/song';
import { getPattern } from '../../guitar/strum';
import { useStore } from '../../lib/store';
import { progress } from '../../state/progress';
import { navigate } from '../../lib/router';
import { LevelDots } from '../../components/Icon';
import { CifraInvite } from '../../components/CifraInvite';
import { cifraSong, listCifras } from '../../state/cifras';
import { InstrumentSwitch } from '../../components/InstrumentSwitch';

const GROUPS: { id: 'brasil' | 'mundo' | 'estudo'; title: string }[] = [
  { id: 'brasil', title: '🇧🇷 Brasileiras' },
  { id: 'mundo', title: '🌎 Do mundo' },
  { id: 'estudo', title: '🎯 Estudos' },
];

export function GuitarSongCard({ song: s, plays }: { song: GuitarSong; plays?: number }) {
  return (
    <button className="card song-card gsong-card" onClick={() => navigate('/violao/' + s.id)}>
      <div className="row between nowrap" style={{ gap: 6 }}>
        <b style={{ textAlign: 'left' }}>{s.title}</b>
        <LevelDots level={s.spec.level} />
      </div>
      <div className="small muted" style={{ textAlign: 'left' }}>
        {s.spec.composer}
      </div>
      <div className="row" style={{ gap: 4, marginTop: 8 }}>
        {s.chords.map((c) => (
          <span key={c} className="chip chord-chip">
            {c}
          </span>
        ))}
        <span className="chip">{s.tab.length ? 'tablatura' : getPattern(s.spec.pattern)?.name}</span>
      </div>
      {!!plays && (
        <div className="tiny muted" style={{ marginTop: 6, textAlign: 'left' }}>
          Tocada {plays}×
        </div>
      )}
    </button>
  );
}

export function GuitarLibrary() {
  const p = useStore(progress);
  const songs = guitarSongs();
  const mine = listCifras(p);
  return (
    <div>
      <div className="page-header">
        <h1 style={{ flex: 1 }}>Músicas</h1>
        <InstrumentSwitch compact />
      </div>
      <CifraInvite />
      {mine.length > 0 && (
        <section style={{ marginTop: 18 }}>
          <h2>🎵 Minhas músicas</h2>
          <div className="grid cols-2">
            {mine.map((c) => (
              <GuitarSongCard key={c.id} song={cifraSong(c)} plays={p.songs[c.id]?.plays} />
            ))}
          </div>
        </section>
      )}
      <p className="muted" style={{ marginTop: 18 }}>
        As músicas do app têm os acordes sobre a letra, a batida acendendo no tempo e o app tocando junto. Todas em domínio público, com arranjos
        para quem está começando.
      </p>
      {GROUPS.map((g) => {
        const list = songs.filter((s) => s.spec.collection === g.id).sort((a, b) => a.spec.level - b.spec.level);
        if (!list.length) return null;
        return (
          <section key={g.id} style={{ marginTop: 18 }}>
            <h2>{g.title}</h2>
            <div className="grid cols-2">
              {list.map((s) => (
                <GuitarSongCard key={s.id} song={s} plays={p.songs[s.id]?.plays} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
