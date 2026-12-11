import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Barline, Dot, Formatter, GhostNote, Renderer, TabNote as VfTabNote, TabStave, Voice, VoiceMode } from 'vexflow/bravura';
import { ensureMusicFonts } from '../score/renderScore';
import type { TabNote } from '../../guitar/song';

const DUR: Record<number, string> = { 4: 'w', 3: 'hd', 2: 'h', 1.5: 'qd', 1: 'q', 0.75: '8d', 0.5: '8', 0.25: '16' };

interface Props {
  notes: TabNote[];
  beatsPerBar: number;
  /** índice da nota atual (destacada) */
  current?: number;
  /** notas já tocadas certas */
  done?: number;
}

/**
 * Tablatura com ritmo (hastes de duração): cada linha é uma corda (a de cima é a 1ª, Mi agudo),
 * o número é a casa. Desenhada com o VexFlow, como a partitura.
 */
export default function TabView({ notes, beatsPerBar, current = -1, done = 0 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 340));
    ro.observe(el);
    setWidth(el.clientWidth || 340);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    void ensureMusicFonts().then(() => setReady(true));
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || !ready) return;
    el.innerHTML = '';
    const bars = Math.max(1, Math.max(...notes.map((n) => n.bar)) + 1);
    const perLine = width < 480 ? 2 : width < 800 ? 3 : 4;
    const lines = Math.ceil(bars / perLine);
    const lineH = 130;
    const renderer = new Renderer(el, Renderer.Backends.SVG);
    renderer.resize(width, lines * lineH + 10);
    const ctx = renderer.getContext();
    const barW = (width - 20) / perLine;
    for (let b = 0; b < bars; b++) {
      const line = Math.floor(b / perLine);
      const col = b % perLine;
      const stave = new TabStave(10 + col * barW, line * lineH, barW);
      if (col === 0) stave.addClef('tab');
      if (b === bars - 1) stave.setEndBarType(Barline.type.END);
      stave.setContext(ctx).draw();
      const inBar = notes.filter((n) => n.bar === b);
      const vf = inBar.map((n) => {
        const dur = DUR[n.beats] ?? 'q';
        const note = n.rest ? new GhostNote({ duration: dur }) : new VfTabNote({ positions: [{ str: n.string, fret: n.fret }], duration: dur }, true);
        if (dur.endsWith('d') && !n.rest) Dot.buildAndAttach([note as VfTabNote], { all: true });
        const idx = notes.indexOf(n);
        if (idx === current) note.setStyle({ fillStyle: '#4f46e5', strokeStyle: '#4f46e5' });
        else if (idx < done) note.setStyle({ fillStyle: '#16a34a', strokeStyle: '#16a34a' });
        return note;
      });
      if (!vf.length) continue;
      const voice = new Voice({ numBeats: beatsPerBar, beatValue: 4 }).setMode(VoiceMode.SOFT);
      voice.addTickables(vf);
      new Formatter().joinVoices([voice]).format([voice], barW - (col === 0 ? 50 : 24));
      voice.draw(ctx, stave);
    }
  }, [notes, beatsPerBar, width, current, done, ready]);

  return <div ref={box} className="tab-view" aria-label="Tablatura" />;
}
