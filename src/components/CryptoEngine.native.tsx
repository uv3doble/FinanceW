import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { CRYPTO_ORIGIN, CRYPTO_PAGE } from '../security/cryptoEnginePage';
import { installPasswordEngine } from '../security/passwordKdf';
const SOURCE = { html: CRYPTO_PAGE, baseUrl: CRYPTO_ORIGIN };
const ERROR = 'No se pudo preparar la seguridad. Inténtalo de nuevo.';
type Job = { submit?: () => void; resolve: (bytes: Uint8Array) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };
export function CryptoEngine() {
  const web = useRef<WebView<object>>(null); const ready = useRef(false); const supported = useRef(true); const sequence = useRef(0); const jobs = useRef(new Map<string, Job>());
  function fail() { ready.current = false; for (const job of jobs.current.values()) { clearTimeout(job.timer); job.reject(Error(ERROR)); } jobs.current.clear(); }
  useEffect(() => {
    const currentJobs = jobs.current;
    const remove = installPasswordEngine((password, salt, iterations) => new Promise((resolve, reject) => {
      if (!supported.current) { reject(Error(ERROR)); return; }
      const id = `kdf-${++sequence.current}`;
      const timer = setTimeout(() => { currentJobs.delete(id); reject(Error(ERROR)); }, 8000);
      const job: Job = { resolve, reject, timer };
      job.submit = () => {
        // JSON encoding is required: passwords are data, never executable source.
        const request = JSON.stringify({ id, password, salt: bytesToHex(salt), iterations });
        web.current?.injectJavaScript(`void window.saviaDerive(${request}); true;`);
        job.submit = undefined;
      };
      currentJobs.set(id, job); if (ready.current) job.submit();
    }));
    return () => { remove(); ready.current = false; for (const job of currentJobs.values()) { clearTimeout(job.timer); job.reject(Error(ERROR)); } currentJobs.clear(); };
  }, []);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }}>
    <WebView<object> ref={web} source={SOURCE} originWhitelist={['*']} javaScriptEnabled domStorageEnabled={false} incognito cacheEnabled={false} sharedCookiesEnabled={false} thirdPartyCookiesEnabled={false} allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false} mixedContentMode="never" setSupportMultipleWindows={false} javaScriptCanOpenWindowsAutomatically={false} webviewDebuggingEnabled={false} scrollEnabled={false} style={{ flex: 0, width: 1, height: 1, backgroundColor: 'transparent' }}
      onShouldStartLoadWithRequest={request => request.url === CRYPTO_ORIGIN || request.url === 'about:blank'}
      onMessage={event => {
        let message; try { message = JSON.parse(event.nativeEvent.data); } catch { return; }
        if (message?.type === 'ready') {
          supported.current = message.supported === true; if (!supported.current) { fail(); return; }
          ready.current = true; for (const job of jobs.current.values()) job.submit?.(); return;
        }
        if (!message || typeof message.id !== 'string') return;
        const job = jobs.current.get(message.id); if (!job) return;
        jobs.current.delete(message.id); clearTimeout(job.timer);
        if (message.type === 'result' && typeof message.hex === 'string' && /^[a-f0-9]{64}$/.test(message.hex)) job.resolve(hexToBytes(message.hex));
        else job.reject(Error(ERROR));
      }}
      onError={fail} onContentProcessDidTerminate={() => { fail(); web.current?.reload(); }} onRenderProcessGone={() => { fail(); web.current?.reload(); }}
    />
  </View>;
}
