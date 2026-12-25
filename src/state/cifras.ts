import { cifraSpec, isCifraId, type Cifra } from '../guitar/cifra';
import { parseSong, type GuitarSong } from '../guitar/song';
import { guitarSong } from '../guitar/songs';
import { progress, type Progress } from './progress';

/** Cifras que a pessoa colou, da mais nova para a mais antiga. */
export function listCifras(p: Progress = progress.get()): Cifra[] {
  return Object.values(p.cifras ?? {})
    .filter((c) => !c.deleted)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function getCifra(id: string, p: Progress = progress.get()): Cifra | undefined {
  const c = p.cifras?.[id];
  return c && !c.deleted ? c : undefined;
}

export function saveCifra(c: Cifra) {
  const now = Date.now();
  progress.set((p) => ({ ...p, cifras: { ...(p.cifras ?? {}), [c.id]: { ...c, updatedAt: now } }, updatedAt: now }));
}

/** Apaga o conteúdo e deixa só a marca, para a exclusão chegar aos outros aparelhos. */
export function deleteCifra(id: string) {
  const c = getCifra(id);
  if (c) saveCifra({ ...c, title: '', artist: undefined, key: undefined, sections: [], deleted: true });
}

// a mesma cifra devolve sempre o mesmo objeto (a tela de tocar recomeça se a música mudar)
const cache = new WeakMap<Cifra, GuitarSong>();

export function cifraSong(c: Cifra): GuitarSong {
  if (!cache.has(c)) cache.set(c, parseSong(cifraSpec(c)));
  return cache.get(c)!;
}

/** Música de violão do app ou cifra da pessoa. */
export function anyGuitarSong(id: string, p: Progress = progress.get()): GuitarSong | undefined {
  if (!isCifraId(id)) return guitarSong(id);
  const c = getCifra(id, p);
  return c && cifraSong(c);
}
