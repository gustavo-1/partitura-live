import { useCallback, useEffect, useRef, useState } from 'react';

export type RecState = 'idle' | 'starting' | 'rec' | 'denied' | 'unsupported' | 'error';

export interface Recording {
  url: string;
  mime: string;
  seconds: number;
}

const supported = () => typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

function pickMime(): string {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'])
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

export const recordingExt = (mime: string) => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm');

/**
 * Grava o violão pelo microfone, só no aparelho (nada é enviado): para ouvir a si mesmo e comparar
 * com o modelo. Sem cancelamento de eco nem redução de ruído, para o som sair como é.
 */
export function useRecorder() {
  const [state, setState] = useState<RecState>(supported() ? 'idle' : 'unsupported');
  const [recording, setRecording] = useState<Recording | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const t0 = useRef(0);
  const urlRef = useRef<string | null>(null);
  // cada start/stop/desmontagem muda a geração: se a permissão do microfone chegar depois de um stop
  // (ou de sair da tela), a gravação não começa e o microfone é liberado
  const gen = useRef(0);

  const release = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  const start = useCallback(async () => {
    if (!supported()) {
      setState('unsupported');
      return false;
    }
    if (rec.current?.state === 'recording') return true;
    setState('starting');
    const my = ++gen.current;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
      if (my !== gen.current) {
        s.getTracks().forEach((t) => t.stop());
        return null; // cancelada enquanto o navegador pedia a permissão
      }
      stream.current = s;
      const mime = pickMime();
      const r = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      r.onstop = () => {
        release();
        const type = r.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks.current, { type });
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = blob.size ? URL.createObjectURL(blob) : null;
        setRecording(urlRef.current ? { url: urlRef.current, mime: type, seconds: (performance.now() - t0.current) / 1000 } : null);
        setState('idle');
      };
      r.start(500);
      rec.current = r;
      t0.current = performance.now();
      setState('rec');
      return true;
    } catch (e) {
      if (my !== gen.current) return null;
      release();
      const name = (e as DOMException)?.name;
      setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
      return false;
    }
  }, []);

  const stop = useCallback(() => {
    if (!rec.current) {
      gen.current++;
      setState((s) => (s === 'starting' ? 'idle' : s));
    }
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
    rec.current = null;
  }, []);

  const clear = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setRecording(null);
  }, []);

  useEffect(
    () => () => {
      gen.current++;
      if (rec.current && rec.current.state !== 'inactive') {
        rec.current.onstop = null;
        rec.current.stop();
      }
      release();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  return { state, recording, start, stop, clear };
}
