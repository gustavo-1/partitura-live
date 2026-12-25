import type { ReactNode } from 'react';
import { allGuitarLessons, findGuitarLesson } from '../../guitar/curriculum';
import { guitarSongs, isGuitarSongId } from '../../guitar/songs';
import { isCifraId } from '../../guitar/cifra';
import { anyGuitarSong, listCifras } from '../../state/cifras';
import { CifraInvite } from '../../components/CifraInvite';
import { useStore } from '../../lib/store';
import { dayCount, progress, today } from '../../state/progress';
import { navigate } from '../../lib/router';
import { TodayPicker } from '../../components/TodayPicker';
import { HabitCard } from '../../components/HabitCard';
import { Icon } from '../../components/Icon';
import { ProgressBar } from '../../components/ui';
import { nextGuitarLessonId } from './GuitarPath';
import { GuitarSongCard } from './GuitarLibrary';
import type { GuitarSong } from '../../guitar/song';
import { dueItems, reviewItems } from '../../guitar/review';

/** Parte da tela inicial quando o instrumento é o violão. `dash` = meta do dia + missões (comuns aos dois). */
export default function GuitarHome({ dash }: { dash: ReactNode }) {
  const p = useStore(progress);
  const all = allGuitarLessons();
  const done = all.filter((x) => (p.lessons[x.lesson.id]?.stars ?? 0) > 0).length;
  const nextId = nextGuitarLessonId(p);
  const next = nextId ? findGuitarLesson(nextId) : null;
  const played = Object.entries(p.songs)
    .filter(([id]) => isGuitarSongId(id) || isCifraId(id))
    .sort((a, b) => b[1].lastPlayed - a[1].lastPlayed);
  const firstTime = done === 0 && played.length === 0;
  const recent = played
    .map(([id]) => anyGuitarSong(id, p))
    .filter((s): s is GuitarSong => !!s)
    .slice(0, 4);
  const suggestions = guitarSongs()
    .filter((s) => !p.songs[s.id])
    .sort((a, b) => a.spec.level - b.spec.level)
    .slice(0, 4);
  // par de acordes com o pior recorde (o que mais precisa de treino)
  const slowest = Object.entries(p.changes ?? {}).sort((a, b) => a[1].best - b[1].best)[0];
  const reviewable = reviewItems((id) => (p.lessons[id]?.stars ?? 0) > 0);
  const due = dueItems(reviewable, p.greview, today()).length;
  const reviewedToday = dayCount(p, 'greviews') > 0;

  const hero = (
    <div className="hero">
      <div className="hero-notes" aria-hidden>
        🎸
      </div>
      <div className="small" style={{ opacity: 0.85, fontWeight: 700 }}>
        {firstTime ? 'Comece por aqui' : next ? `Trilha do violão · ${done}/${all.length} lições` : 'Trilha concluída!'}
      </div>
      <h1 style={{ margin: '4px 0 8px' }}>{next ? next.lesson.title : 'Você completou a trilha do violão!'}</h1>
      <p className="muted" style={{ maxWidth: 520 }}>
        {next
          ? firstTime
            ? 'Afinar, conhecer o violão e tocar o primeiro acorde com a primeira batida — tudo nesta primeira lição.'
            : `${next.unit.title} · ${next.lesson.summary}`
          : 'Continue com as músicas, a revisão e o minuto de trocas. Novas unidades estão chegando.'}
      </p>
      <div className="row" style={{ marginTop: 6 }}>
        {next ? (
          <button className="btn lg" onClick={() => navigate('/violao/licao/' + next.lesson.id)}>
            <Icon name="play" /> {firstTime ? 'Começar' : 'Continuar'}
          </button>
        ) : (
          <button className="btn lg" onClick={() => navigate('/musicas')}>
            <Icon name="music" /> Ver músicas
          </button>
        )}
        <ProgressBar value={done / all.length} />
      </div>
    </div>
  );

  return (
    <>
      {firstTime && hero}
      {dash}
      {!firstTime && (
        <TodayPicker
          instrument="violao"
          routes={{
            two: '/treino/trocas',
            five: next ? '/violao/licao/' + next.lesson.id : '/treino/revisao',
            ten: recent[0] || suggestions[0] ? '/violao/' + encodeURIComponent((recent[0] ?? suggestions[0]).id) : '/musicas',
            phone: [
              { href: '/treino/acordes', label: 'desenhos de acordes' },
              { href: '/treino/ouvido', label: 'treino de ouvido' },
              { href: '/treino/ritmo', label: 'ritmo batendo na tela' },
            ],
          }}
        />
      )}
      {!firstTime && <HabitCard />}
      {!firstTime && hero}

      {reviewable.length > 0 && (
        <button className={'card review-cta' + (due > 0 && !reviewedToday ? ' big' : '')} onClick={() => navigate('/treino/revisao')}>
          <span className="review-ic-sm">🔁</span>
          <span style={{ flex: 1, textAlign: 'left' }}>
            <b>Revisão do violão</b>
            <span className="small muted" style={{ display: 'block' }}>
              {due > 0
                ? `${due} ${due === 1 ? 'item pronto' : 'itens prontos'} para revisar: acordes de memória, trocas e batidas · ~4 min`
                : reviewedToday
                  ? '✓ Revisado hoje. O que você acertou volta daqui a alguns dias.'
                  : 'Tudo em dia. Acordes, trocas e batidas voltam no dia certo.'}
            </span>
          </span>
          <Icon name="next" />
        </button>
      )}

      <div className="section-title">
        <h2>Treino rápido</h2>
        <a href="#/treino" className="small">
          Ver todos
        </a>
      </div>
      <div className="quick-grid">
        <button className="card quick" onClick={() => navigate('/treino/afinador')}>
          <span className="quick-ic">🎚️</span>
          <b>Afinador</b>
          <span className="tiny muted">Corda por corda, pelo microfone</span>
        </button>
        <button className="card quick" onClick={() => navigate('/treino/trocas')}>
          <span className="quick-ic">⚡</span>
          <b>Minuto de trocas</b>
          <span className="tiny muted">
            {slowest ? `Mais lenta: ${slowest[0].replace('|', ' ↔ ')} (${slowest[1].best}/min)` : 'Troque entre dois acordes por 1 minuto'}
          </span>
        </button>
        <button className="card quick" onClick={() => navigate('/treino/acordes')}>
          <span className="quick-ic">📖</span>
          <b>Acordes</b>
          <span className="tiny muted">Desenho, som e conferência</span>
        </button>
        <button className="card quick" onClick={() => navigate('/musicas')}>
          <span className="quick-ic">🎶</span>
          <b>Músicas</b>
          <span className="tiny muted">Cifra, batida e o app tocando junto</span>
        </button>
      </div>

      {!firstTime && !listCifras(p).length && <CifraInvite />}

      {recent.length > 0 && (
        <>
          <div className="section-title">
            <h2>Continuar praticando</h2>
          </div>
          <div className="grid cols-2">
            {recent.map((s) => (
              <GuitarSongCard key={s.id} song={s} plays={p.songs[s.id]?.plays} />
            ))}
          </div>
        </>
      )}

      {suggestions.length > 0 && (
        <>
          <div className="section-title">
            <h2>Músicas para começar</h2>
            <a href="#/musicas" className="small">
              Ver todas
            </a>
          </div>
          <div className="grid cols-2">
            {suggestions.map((s) => (
              <GuitarSongCard key={s.id} song={s} />
            ))}
          </div>
        </>
      )}

      {firstTime && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>Como o app ouve o violão</h3>
          <p className="small muted" style={{ marginBottom: 6 }}>
            Deixe o celular ou computador a uns 30–50 cm do violão e permita o <b>microfone</b> quando pedido. O app usa o microfone para o afinador,
            para reconhecer o acorde (e a corda que não soou), seguir as notas de uma melodia e conferir se cada batida caiu no tempo. Ambientes
            silenciosos funcionam melhor.
          </p>
          <p className="small muted" style={{ marginBottom: 0 }}>
            A direção da batida (para baixo ou para cima) não dá para ouvir com segurança pelo microfone: nisso, o app mostra, toca junto com você e
            pede que você mesmo avalie como foi.
          </p>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => navigate('/treino/afinador')}>
              <Icon name="tuner" /> Afinar o violão
            </button>
          </div>
        </div>
      )}
    </>
  );
}
