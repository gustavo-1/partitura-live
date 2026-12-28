import type { ReactNode } from 'react';
import type { CoachComment } from '../coach/comment';

/** Comentário curto do fim do exercício, com o botão do próximo passo (se houver). */
export function CoachCard({ comment, children }: { comment: CoachComment; children?: ReactNode }) {
  return (
    <div className="banner small coach-card" data-topic={comment.topic}>
      <span aria-hidden="true" className="coach-icon">
        {comment.tone === 'ok' ? '👏' : '💡'}
      </span>
      <div className="coach-body">
        <span>{comment.text}</span>
        {children}
      </div>
    </div>
  );
}
