import { TunerPanel } from '../../components/guitar/TunerPanel';
import { Icon } from '../../components/Icon';
import { back } from '../../lib/router';

export default function TunerScreen() {
  return (
    <div>
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => back('/treino')} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>Afinador</h1>
      </div>
      <div className="card">
        <TunerPanel />
      </div>
      <div className="card flat small" style={{ marginTop: 12 }}>
        <b>Dicas</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
          <li>Afine sempre subindo até a nota: se passar do ponto, afrouxe um pouco e aperte de novo.</li>
          <li>Toque com força média e deixe a corda soar; o ponteiro estabiliza em meio segundo.</li>
          <li>Cordas de nylon novas desafinam rápido nos primeiros dias — afine antes de cada prática.</li>
          <li>Afinação padrão, da mais grossa para a mais fina: Mi, Lá, Ré, Sol, Si, Mi.</li>
        </ul>
      </div>
    </div>
  );
}
