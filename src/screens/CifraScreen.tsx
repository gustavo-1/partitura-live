import { useMemo, useRef, useState } from 'react';
import { BpmInput } from '../components/BpmInput';
import { ChordDiagram } from '../components/guitar/ChordDiagram';
import { Icon } from '../components/Icon';
import { Seg } from '../components/ui';
import { strumChord } from '../guitar/play';
import {
  allChords,
  CIFRA_PREFIX,
  easiestShift,
  formatLine,
  parseCifra,
  parseLine,
  patternsFor,
  playedChord,
  readChord,
  simplified,
  type Cifra,
  type CifraChord,
  type CifraTime,
} from '../guitar/cifra';
import { back, navigate } from '../lib/router';
import { useStore } from '../lib/store';
import { deleteCifra, getCifra, saveCifra } from '../state/cifras';
import { progress } from '../state/progress';
import { settings } from '../state/settings';

const EXAMPLE = `[Intro] G  D  Em  C

[Refrão]
G                D
  aqui vem a letra da música
Em               C
  os acordes ficam em cima dela`;

const TIMES: { value: CifraTime; label: string }[] = [
  { value: '4/4', label: '4/4 (mais comum)' },
  { value: '3/4', label: '3/4 (valsa)' },
  { value: '2/4', label: '2/4' },
  { value: '6/8', label: '6/8' },
];
const FIRST_PATTERN: Record<CifraTime, string> = { '4/4': 't4', '3/4': 't3', '2/4': 't2', '6/8': 'arpejo-68' };

const newId = () => CIFRA_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Colar uma cifra e transformá-la numa música tocável; com `id`, editar uma que já existe. */
export default function CifraScreen({ id }: { id?: string }) {
  const p = useStore(progress);
  const guitar = useStore(settings).instrument === 'violao';
  const saved = id ? getCifra(id, p) : undefined;
  const [draft, setDraft] = useState<Cifra | null>(saved ?? null);
  if (id && !saved && !draft) return <div className="empty">Música não encontrada.</div>;
  const open = (c: Cifra) => navigate((guitar ? '/violao/' : '/musica/') + encodeURIComponent(c.id), true);
  return (
    <div className="cifra-screen">
      <div className="page-header">
        <button className="btn ghost icon" onClick={() => (draft && !id ? setDraft(null) : back('/musicas'))} aria-label="Voltar">
          <Icon name="back" />
        </button>
        <h1 style={{ flex: 1 }}>{id ? 'Editar música' : 'Tocar uma música que eu conheço'}</h1>
      </div>
      {draft ? (
        <Editor
          draft={draft}
          guitar={guitar}
          onChange={setDraft}
          onSave={() => {
            const c = { ...draft, title: draft.title.trim() || 'Minha música', artist: draft.artist?.trim() || undefined };
            saveCifra(c);
            open(c);
          }}
          onDelete={
            id
              ? () => {
                  if (!confirm(`Apagar “${draft.title}”? Não dá para desfazer.`)) return;
                  deleteCifra(id);
                  navigate('/musicas', true);
                }
              : undefined
          }
        />
      ) : (
        <Paste onReady={setDraft} />
      )}
    </div>
  );
}

function Paste({ onReady }: { onReady: (c: Cifra) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const canRead = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;
  const read = (src: string) => {
    const r = parseCifra(src);
    if (!r.sections.length) {
      setError('Não achei acordes nesse texto. Copie a cifra inteira, com os acordes em cima da letra, ou digite só os acordes: G D Em C.');
      return;
    }
    const time = r.time ?? '4/4';
    const now = Date.now();
    onReady({
      id: newId(),
      title: r.title?.slice(0, 80) ?? '',
      artist: r.artist?.slice(0, 80),
      key: r.key,
      capo: r.capo,
      shift: 0,
      time,
      tempo: Math.max(40, Math.min(220, r.tempo ?? 80)),
      pattern: FIRST_PATTERN[time],
      sections: r.sections,
      createdAt: now,
      updatedAt: now,
    });
  };
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        Copie a cifra de um site (com a letra e tudo) e cole aqui. Também vale digitar só os acordes.
      </p>
      <textarea
        ref={ref}
        className="cifra-input"
        rows={11}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        placeholder={EXAMPLE}
        aria-label="Texto da cifra"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      {error && (
        <div className="banner bad small" role="alert">
          <Icon name="info" size={18} /> <div>{error}</div>
        </div>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary" disabled={!text.trim()} onClick={() => read(text)}>
          Achar os acordes
        </button>
        {canRead && (
          <button
            className="btn"
            onClick={async () => {
              try {
                const t = await navigator.clipboard.readText();
                if (t) {
                  setText(t);
                  setError(null);
                }
              } catch {
                ref.current?.focus();
                setError('O navegador não deixou ler o que você copiou. Toque e segure no campo e escolha “Colar”.');
              }
            }}
          >
            Colar
          </button>
        )}
        <button className="btn ghost" onClick={() => read(EXAMPLE)}>
          Ver um exemplo
        </button>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>
        🔒 A letra não é guardada: ficam só os acordes, e só na sua conta. Ninguém mais vê.
      </p>
    </div>
  );
}

type Pos = { s: number; l: number; c: number };

function Editor({
  draft,
  guitar,
  onChange,
  onSave,
  onDelete,
}: {
  draft: Cifra;
  guitar: boolean;
  onChange: (c: Cifra) => void;
  onSave: () => void;
  onDelete?: () => void;
}) {
  const [sel, setSel] = useState<Pos | null>(null);
  const set = (x: Partial<Cifra>) => onChange({ ...draft, ...x });
  const shift = guitar ? draft.shift : 0;
  const easy = useMemo(() => easiestShift(draft.sections, draft.capo), [draft.sections, draft.capo]);
  const simple = useMemo(() => simplified(draft.sections), [draft.sections]);
  const chords = allChords(draft.sections);
  const distinct = [...new Set(chords.map((c) => playedChord(c.sym, shift)))];
  const durations = new Set(chords.map((c) => c.bars));
  const patterns = patternsFor(draft.time);

  const setAll = (bars: number) =>
    set({ sections: draft.sections.map((s) => ({ ...s, lines: s.lines.map((l) => formatLine(parseLine(l).map((c) => ({ ...c, bars })))) })) });
  const editLine = (at: Pos, fn: (list: CifraChord[]) => CifraChord[]) =>
    set({
      sections: draft.sections
        .map((s, si) => (si !== at.s ? s : { ...s, lines: s.lines.map((l, li) => (li !== at.l ? l : formatLine(fn(parseLine(l))))) }))
        .map((s) => (s.lines.some((l) => !l) ? { ...s, lines: s.lines.filter(Boolean) } : s))
        .filter((s) => s.lines.length),
    });

  const picked = sel && parseLine(draft.sections[sel.s]?.lines[sel.l] ?? '')[sel.c];

  return (
    <div className="stack">
      <div className="cifra-names">
        <label className="stack" style={{ gap: 4 }}>
          <span className="small muted">Nome da música</span>
          <input value={draft.title} maxLength={80} placeholder="Minha música" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span className="small muted">Artista (opcional)</span>
          <input value={draft.artist ?? ''} maxLength={80} onChange={(e) => set({ artist: e.target.value })} />
        </label>
      </div>

      <div className="card">
        <div className="row between">
          <b aria-live="polite">
            {distinct.length} {distinct.length === 1 ? 'acorde' : 'acordes'} na música
          </b>
          {guitar && <span className="tiny muted">Toque para ouvir</span>}
        </div>
        {guitar ? (
          <div className="gsong-chords">
            {distinct.map((c) => (
              <div key={c} className="gsong-chord">
                <ChordDiagram chord={c} size={72} onClick={() => void strumChord(c)} />
              </div>
            ))}
          </div>
        ) : (
          <div className="cifra-chips">
            {distinct.map((c) => (
              <span key={c} className="chip chord-chip">
                {c}
              </span>
            ))}
          </div>
        )}
        {simple.length > 0 && (
          <p className="tiny muted" style={{ margin: '6px 0 0' }}>
            Simplifiquei para ficar mais fácil: {simple.map(([a, b]) => `${a} → ${b}`).join(', ')}.
          </p>
        )}
      </div>

      {guitar && (easy > 0 || draft.shift > 0) && (
        <div className="card guide-card">
          <b>{draft.shift ? 'Usando formas mais fáceis' : 'Dá para tocar com formas mais fáceis'}</b>
          <Seg<string>
            value={String(draft.shift)}
            onChange={(v) => set({ shift: Number(v) })}
            options={[
              { value: '0', label: 'Como na cifra' },
              { value: String(draft.shift || easy), label: `Mais fácil (capotraste na ${draft.capo + (draft.shift || easy)}ª)` },
            ]}
          />
          <p className="tiny muted" style={{ margin: 0 }}>
            {draft.shift
              ? `Aqui no app, toque sem capotraste. Para tocar junto com a gravação original, ponha o capotraste na ${draft.capo + draft.shift}ª casa.`
              : 'Troca os acordes com pestana por acordes abertos.'}
          </p>
        </div>
      )}

      <div className="card">
        <b>Confira a sequência</b>
        <p className="tiny muted" style={{ margin: '2px 0 4px' }}>
          Toque num acorde para trocar, mudar a duração ou apagar.
        </p>
        {draft.sections.map((s, si) => (
          <div key={si}>
            {s.name && <div className="cifra-section">{s.name}</div>}
            {s.lines.map((l, li) => (
              <div key={li}>
                <div className="cifra-chips">
                  {parseLine(l).map((c, ci) => {
                    const on = sel?.s === si && sel.l === li && sel.c === ci;
                    return (
                      <button
                        key={ci}
                        className={'chip-btn chord-chip' + (on ? ' on' : '')}
                        aria-pressed={on}
                        onClick={() => setSel(on ? null : { s: si, l: li, c: ci })}
                      >
                        {playedChord(c.sym, shift)}
                        {c.bars !== 1 && <small> {durLabel(c.bars)}</small>}
                      </button>
                    );
                  })}
                </div>
                {sel && picked && sel.s === si && sel.l === li && (
                  <ChordEditor
                    key={`${si}.${li}.${sel.c}`}
                    chord={picked}
                    onChord={(sym) => editLine(sel, (list) => list.map((c, i) => (i === sel.c ? { ...c, sym } : c)))}
                    onBars={(bars) => editLine(sel, (list) => list.map((c, i) => (i === sel.c ? { ...c, bars } : c)))}
                    onAdd={() => {
                      editLine(sel, (list) => [...list.slice(0, sel.c + 1), { ...list[sel.c] }, ...list.slice(sel.c + 1)]);
                      setSel({ ...sel, c: sel.c + 1 });
                    }}
                    onRemove={
                      chords.length > 1
                        ? () => {
                            editLine(sel, (list) => list.filter((_, i) => i !== sel.c));
                            setSel(null);
                          }
                        : undefined
                    }
                  />
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="card stack" style={{ gap: 12 }}>
        <div>
          <div className="small muted" style={{ marginBottom: 4 }}>
            Cada acorde dura
          </div>
          <Seg<string>
            value={durations.size === 1 ? String([...durations][0]) : ''}
            onChange={(v) => setAll(Number(v))}
            options={[
              { value: '0.5', label: '½ compasso' },
              { value: '1', label: '1 compasso' },
              { value: '2', label: '2 compassos' },
            ]}
          />
          <p className="tiny muted" style={{ margin: '4px 0 0' }}>
            A cifra não diz isso. Se trocar cedo ou tarde demais, mude aqui.
          </p>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <label className="row" style={{ gap: 6 }}>
            <span className="small muted">Compasso</span>
            <select
              value={draft.time}
              onChange={(e) => {
                const time = e.target.value as CifraTime;
                set({ time, pattern: FIRST_PATTERN[time] });
              }}
            >
              {TIMES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <span className="row" style={{ gap: 6 }}>
            <span className="small muted">Andamento</span>
            <BpmInput bpm={draft.tempo} onSet={(tempo) => set({ tempo })} className="chip" />
          </span>
        </div>
        {guitar && patterns.length > 1 && (
          <div>
            <div className="small muted" style={{ marginBottom: 4 }}>
              Batida
            </div>
            <div className="chip-choices" role="radiogroup" aria-label="Batida">
              {patterns.map((x) => (
                <button
                  key={x.id}
                  role="radio"
                  aria-checked={x.id === draft.pattern}
                  className={'chip-btn' + (x.id === draft.pattern ? ' on' : '')}
                  onClick={() => set({ pattern: x.id })}
                >
                  {x.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary lg" onClick={onSave}>
          <Icon name="play" /> Salvar e tocar
        </button>
        {onDelete && (
          <button className="btn ghost danger" onClick={onDelete}>
            <Icon name="trash" /> Apagar
          </button>
        )}
      </div>
    </div>
  );
}

const durLabel = (b: number) => (b === 0.5 ? '½' : b === 0.25 ? '¼' : `${String(b).replace('.', ',')}×`);

function ChordEditor({
  chord,
  onChord,
  onBars,
  onAdd,
  onRemove,
}: {
  chord: CifraChord;
  onChord: (sym: string) => void;
  onBars: (bars: number) => void;
  onAdd: () => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(chord.sym);
  const read = readChord(name.charAt(0).toUpperCase() + name.slice(1));
  return (
    <div className="card flat chord-edit">
      <label className="row" style={{ gap: 6 }}>
        <span className="small muted">Na cifra</span>
        <input
          value={name}
          size={7}
          maxLength={14}
          aria-label="Acorde"
          aria-invalid={!read}
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            setName(v);
            const ok = readChord(v.charAt(0).toUpperCase() + v.slice(1));
            if (ok) onChord(ok);
          }}
        />
      </label>
      {!read && <span className="tiny bad-text">Não conheço esse acorde. Exemplos: G, Am, F#m7, D/F#.</span>}
      <Seg<string>
        value={String(chord.bars)}
        onChange={(v) => onBars(Number(v))}
        options={[
          { value: '0.5', label: '½' },
          { value: '1', label: '1' },
          { value: '2', label: '2 compassos' },
        ]}
      />
      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm" onClick={onAdd}>
          Repetir ao lado
        </button>
        {onRemove && (
          <button className="btn sm ghost danger" onClick={onRemove}>
            Apagar
          </button>
        )}
      </div>
    </div>
  );
}
