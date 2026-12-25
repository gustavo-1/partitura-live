/**
 * Versão de teste (links de teste de cada branch e `npm run previa`).
 * Ativada no build com VITE_TESTE="branch abc1234". Nesse modo o app não fala com o Firebase
 * de produção (ver activeConfig em firebase.ts), começa com dados de exemplo para que todas as
 * telas tenham conteúdo e mostra uma faixa avisando que é teste.
 * Importado por lib/store.ts: roda antes de qualquer store ler o localStorage.
 */
import type { Progress } from '../state/progress';
import type { Settings } from '../state/settings';

export const VERSAO_TESTE = ((import.meta.env.VITE_TESTE as string | undefined) ?? '').trim();

function dia(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Dados de exemplo: algumas lições e músicas feitas, uma semana de prática, trocas e batidas no violão. */
export function dadosDeExemplo(agora = Date.now()): { settings: Partial<Settings>; progress: Progress } {
  const lesson = (stars: number) => ({ stars, best: 0.6 + stars * 0.12, attempts: 1 + stars, completedAt: agora - 86_400_000 * (4 - stars) });
  const song = (best: number, plays: number, dias: number) => ({ best, plays, lastPlayed: agora - 86_400_000 * dias, steps: { rh: best } });
  const practice: Record<string, number> = {};
  for (let i = -6; i <= -1; i++) practice[dia(i)] = 240 + ((((i * 97) % 300) + 300) % 300);
  return {
    settings: { onboarded: true, instrument: 'piano' },
    progress: {
      lessons: { u1l1: lesson(3), u1l2: lesson(3), u1l3: lesson(2), u1l4: lesson(2), u1l5: lesson(1), 'v-1-1': lesson(3), 'v-1-2': lesson(2) },
      songs: { 'paozinho-quente': song(0.92, 4, 1), 'brilha-estrelinha': song(0.78, 2, 2), 'g-ode-alegria': song(0.85, 3, 1) },
      songTitles: { 'paozinho-quente': 'Pãozinho quente', 'brilha-estrelinha': 'Brilha, brilha estrelinha', 'g-ode-alegria': 'Ode à alegria' },
      noteStats: {},
      practice,
      xp: 340,
      xpDays: {},
      streak: { current: 6, best: 6, lastDay: dia(-1) },
      events: [{ k: 'streak', t: 'Chegou a 3 dias seguidos de prática', at: agora - 3 * 86_400_000 }],
      badges: {},
      flags: {},
      freezes: 1,
      cifras: {
        'cifra-exemplo': {
          id: 'cifra-exemplo',
          title: 'Minha sequência de exemplo',
          capo: 0,
          shift: 0,
          time: '4/4',
          tempo: 84,
          pattern: 't4',
          sections: [
            { name: 'Intro', lines: ['G D Em C'] },
            { name: 'Refrão', lines: ['G D/F# Em C', 'Am D:0.5 D7:0.5 G:2'] },
          ],
          createdAt: agora - 2 * 86_400_000,
          updatedAt: agora - 2 * 86_400_000,
        },
      },
      changes: { 'D|A7': { best: 24, n: 3, last: agora - 86_400_000 } },
      updatedAt: agora,
    },
  };
}

function preparar() {
  if (!VERSAO_TESTE) return;
  try {
    if (!localStorage.getItem('pl.teste')) {
      const d = dadosDeExemplo();
      localStorage.setItem('pl.settings', JSON.stringify(d.settings));
      localStorage.setItem('pl.progress', JSON.stringify(d.progress));
      localStorage.setItem('pl.teste', VERSAO_TESTE);
    }
  } catch {
    /* sem armazenamento: o app abre vazio */
  }
  const faixa = () => {
    const el = document.createElement('div');
    el.className = 'faixa-teste';
    el.textContent = `Teste · ${VERSAO_TESTE} · dados de exemplo, sem banco real`;
    const zerar = document.createElement('button');
    zerar.textContent = 'Recomeçar';
    zerar.onclick = () => {
      localStorage.clear();
      location.reload();
    };
    el.appendChild(zerar);
    document.body.appendChild(el);
    const ajusta = () => (document.body.style.paddingTop = el.offsetHeight + 'px');
    ajusta();
    addEventListener('resize', ajusta);
  };
  if (document.body) faixa();
  else addEventListener('DOMContentLoaded', faixa);
}
preparar();
