import { describe, expect, it } from 'vitest';
import { dadosDeExemplo } from '../src/lib/teste';
import { emptyProgress } from '../src/state/progress';
import { allLessons } from '../src/data/curriculum';
import { builtinSongs } from '../src/data/songs';
import { allGuitarLessons } from '../src/guitar/curriculum';
import { guitarSong } from '../src/guitar/songs';
import { cifraPianoSong } from '../src/guitar/cifra';
import { cifraSong } from '../src/state/cifras';

describe('versão de teste', () => {
  const d = dadosDeExemplo(new Date(2026, 11, 25, 12).getTime());

  it('os dados de exemplo têm todos os campos do progresso real', () => {
    for (const k of Object.keys(emptyProgress)) expect(d.progress).toHaveProperty(k);
  });

  it('aponta para lições e músicas que existem', () => {
    const lessons = new Set([...allLessons(), ...allGuitarLessons()].map((l) => l.lesson.id));
    for (const id of Object.keys(d.progress.lessons)) expect(lessons.has(id), id).toBe(true);
    const songs = new Set(builtinSongs().map((s) => s.id));
    for (const id of Object.keys(d.progress.songs)) expect(songs.has(id) || !!guitarSong(id), id).toBe(true);
  });

  it('a cifra de exemplo vira música no violão e no teclado', () => {
    for (const c of Object.values(d.progress.cifras!)) {
      expect(cifraSong(c).bars.length).toBeGreaterThan(4);
      expect(cifraPianoSong(c).notes.length).toBeGreaterThan(4);
    }
  });

  it('preenche a tela inicial: sequência, prática da semana e XP', () => {
    expect(d.progress.streak.current).toBeGreaterThan(0);
    expect(Object.keys(d.progress.practice)).toHaveLength(6);
    expect(d.progress.xp).toBeGreaterThan(0);
  });
});
