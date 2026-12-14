import { Capacitor, registerPlugin } from '@capacitor/core';

export type ReciteError = 'denied' | 'permission-needed' | 'unavailable' | 'no-match' | 'cancelled' | 'error';
export class ReciteFailure extends Error {
  constructor(public code: ReciteError) { super(code); }
}

const nativeRecite = registerPlugin<{
  start(options: { language: string; requestPermission: boolean }): Promise<{ transcript: string }>;
  stop(): Promise<void>;
}>('Recite');

/** Android uses its speech service directly; browser recognition uses its own permission flow. */
export async function startRecite(signal: AbortSignal, requestPermission: boolean): Promise<string> {
  if (signal.aborted) throw new ReciteFailure('cancelled');
  if (Capacitor.getPlatform() === 'android') {
    const cancel = () => { void nativeRecite.stop().catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      const { transcript } = await nativeRecite.start({ language: 'ar-SA', requestPermission });
      if (signal.aborted) throw new ReciteFailure('cancelled');
      if (!transcript?.trim()) throw new ReciteFailure('no-match');
      return transcript;
    } catch (error) {
      const message = typeof error === 'string' ? error : (error as Error | null)?.message;
      switch (message) {
        case 'denied': case 'permission-needed': case 'unavailable': case 'no-match': case 'cancelled':
          throw new ReciteFailure(message);
        default: throw new ReciteFailure('error');
      }
    } finally { signal.removeEventListener('abort', cancel); }
  }

  const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!Recognition) throw new ReciteFailure('unavailable');
  return new Promise<string>((resolve, reject) => {
    const recognition = new Recognition();
    recognition.lang = 'ar-SA';
    recognition.continuous = false;
    recognition.interimResults = false;
    function finish(error?: ReciteError, transcript?: string) {
      signal.removeEventListener('abort', cancel);
      recognition.onresult = recognition.onerror = recognition.onend = null;
      if (error) reject(new ReciteFailure(error));
      else resolve(transcript!);
    }
    function cancel() {
      finish('cancelled');
      try { recognition.abort(); } catch { /* already stopped */ }
    }
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript?.trim()) finish(undefined, transcript);
      else finish('no-match');
    };
    recognition.onerror = ({ error }: { error: string }) => {
      finish(error === 'not-allowed' || error === 'service-not-allowed' ? 'denied'
        : error === 'audio-capture' || error === 'language-not-supported' ? 'unavailable'
        : error === 'no-speech' ? 'no-match' : error === 'aborted' ? 'cancelled' : 'error');
    };
    recognition.onend = () => finish('no-match');
    signal.addEventListener('abort', cancel, { once: true });
    try { recognition.start(); }
    catch (error) { finish((error as Error).name === 'NotAllowedError' ? 'denied' : 'error'); }
  });
}
