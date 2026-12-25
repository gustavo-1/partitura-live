import { navigate } from '../lib/router';
import { Icon } from './Icon';

/** Convite para colar a cifra de uma música que a pessoa já conhece. */
export function CifraInvite() {
  return (
    <button className="card review-cta cifra-invite" onClick={() => navigate('/cifra')}>
      <span className="review-ic-sm">🎵</span>
      <span style={{ flex: 1, textAlign: 'left' }}>
        <b>Tocar uma música que eu conheço</b>
        <span className="small muted" style={{ display: 'block' }}>
          Cole a cifra de qualquer site: o app acha os acordes e toca com você.
        </span>
      </span>
      <Icon name="next" />
    </button>
  );
}
