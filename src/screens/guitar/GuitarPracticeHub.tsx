import { navigate } from '../../lib/router';
import { useStore } from '../../lib/store';
import { progress, today } from '../../state/progress';
import { InstrumentSwitch } from '../../components/InstrumentSwitch';
import { dueItems, reviewItems } from '../../guitar/review';


const TOOLS = [
  {
    href: '/treino/revisao',
    icon: '🔁',
    title: 'Revisão do violão',
    desc: 'Acordes de memória, trocas e batidas que você já aprendeu, de volta no dia certo (repetição espaçada).',
  },
  { href: '/treino/afinador', icon: '🎚️', title: 'Afinador', desc: 'Pelo microfone, corda a corda. Afine antes de cada prática — cordas de nylon desafinam fácil.' },
  {
    href: '/treino/trocas',
    icon: '⚡',
    title: 'Minuto de trocas',
    desc: 'Quantas trocas limpas você faz em um minuto entre dois acordes. O app guarda o recorde de cada par e sugere os que estão mais lentos.',
  },
  {
    href: '/treino/batida',
    icon: '🥁',
    title: 'Batida no tempo',
    desc: 'Toque a batida junto com o clique: o microfone mostra cada batida no tempo, adiantada ou atrasada.',
  },
  { href: '/treino/acordes', icon: '📖', title: 'Dicionário de acordes', desc: 'Desenho, som e conferência corda por corda de cada acorde.' },
];

export function GuitarPracticeHub() {
  const p = useStore(progress);
  const pairs = Object.entries(p.changes ?? {}).length;
  const due = dueItems(
    reviewItems((id) => (p.lessons[id]?.stars ?? 0) > 0),
    p.greview,
    today(),
  ).length;
  return (
    <div>
      <div className="page-header">
        <h1 style={{ flex: 1 }}>Treino</h1>
        <InstrumentSwitch compact />
      </div>
      <p className="muted">Exercícios curtos para todos os dias. 10–15 minutos de violão por dia rendem mais do que uma hora no fim de semana.</p>
      <div className="stack">
        {TOOLS.map((t) => (
          <button key={t.href} className="card tool-card" onClick={() => navigate(t.href)}>
            <span className="tool-ic">{t.icon}</span>
            <span style={{ flex: 1, textAlign: 'left' }}>
              <b>{t.title}</b>
              <span className="small muted" style={{ display: 'block' }}>
                {t.desc}
              </span>
              {t.href === '/treino/trocas' && pairs > 0 && <span className="tiny muted">{pairs} pares treinados</span>}
              {t.href === '/treino/revisao' && due > 0 && (
                <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  {due} {due === 1 ? 'item pronto' : 'itens prontos'} para hoje
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
