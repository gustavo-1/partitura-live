import { navigate } from '../../lib/router';
import { useStore } from '../../lib/store';
import { progress } from '../../state/progress';
import { InstrumentSwitch } from '../../components/InstrumentSwitch';

const TOOLS = [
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
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
