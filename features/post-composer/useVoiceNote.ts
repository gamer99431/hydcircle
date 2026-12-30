'use client';

import { useEffect, useRef, useState } from 'react';

export function useVoiceNote(onRecorded: (file: File) => void, onError: (message: string) => void) {
  const recorder = useRef<MediaRecorder | null>(null);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const active = recorder.current;
      recorder.current = null;
      if (active && active.state !== 'inactive') active.stop();
      active?.stream.getTracks().forEach(track => track.stop());
    };
  }, []);

  async function toggle() {
    if (phase === 'recording') {
      setPhase('stopping');
      recorder.current?.stop();
      return;
    }
    if (phase !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('Voice recording is unavailable in this browser.');
      return;
    }
    onError('');
    setPhase('starting');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg']
        .find(type => MediaRecorder.isTypeSupported(type));
      const active = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.current = active;
      const chunks: Blob[] = [];
      active.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      active.onerror = () => {
        active.stream.getTracks().forEach(track => track.stop());
        if (recorder.current !== active) return;
        recorder.current = null;
        setPhase('idle');
        onError('Recording was interrupted. Try again.');
      };
      active.onstop = () => {
        active.stream.getTracks().forEach(track => track.stop());
        if (recorder.current !== active) return;
        recorder.current = null;
        setPhase('idle');
        if (!chunks.length) return onError('No audio recorded. Try again.');
        const type = (active.mimeType || chunks[0].type).split(';')[0];
        onRecorded(new File(chunks, `voice.${type === 'audio/mp4' ? 'm4a' : type.slice(6)}`, { type }));
      };
      active.start();
      setPhase('recording');
    } catch {
      recorder.current = null;
      stream?.getTracks().forEach(track => track.stop());
      if (mounted.current) {
        setPhase('idle');
        onError('Could not start recording. Check microphone access and try again.');
      }
    }
  }
  return { phase, toggle };
}
