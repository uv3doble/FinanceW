import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Picker from 'expo-document-picker';
import { ResultCode, startActivityAsync } from 'expo-intent-launcher';
import { attachmentMime, type Attachment } from './messages';

const speech = requireOptionalNativeModule<{ listen(locale: string): Promise<string>; cancel(): void; stop(): void }>('FinanceWSpeech');
export function cancelVoice() { speech?.cancel(); }
export function stopVoice() { speech?.stop(); }

export async function dictate(locale: string, onStart: () => void): Promise<string> {
  if (Platform.OS !== 'android') throw Error('keyboard');
  if (speech) {
    const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) throw Error('permission');
    onStart();
    return speech.listen(locale);
  }
  const result = await startActivityAsync('android.speech.action.RECOGNIZE_SPEECH', {
    extra: {
      'android.speech.extra.LANGUAGE_MODEL': 'free_form',
      'android.speech.extra.LANGUAGE': locale,
    },
  });
  if (result.resultCode === ResultCode.Canceled) return '';
  const choices = (result.extra as Record<string, unknown>)?.['android.speech.extra.RESULTS'];
  if (!Array.isArray(choices) || typeof choices[0] !== 'string') throw Error('keyboard');
  return choices[0].trim();
}

export async function pick(existing: Attachment[], images: boolean): Promise<Attachment[]> {
  const result = await Picker.getDocumentAsync({
    type: images ? ['image/jpeg', 'image/png', 'image/webp'] : ['application/pdf', 'text/plain', 'text/csv', 'application/vnd.ms-excel'],
    multiple: true, copyToCacheDirectory: Platform.OS === 'ios',
  });
  if (result.canceled) return existing;
  const files = [...existing];
  let size = files.reduce((sum, a) => sum + (a.size ?? a.base64.length * 0.75), 0);
  try {
    if (result.assets.length + files.length > 6) throw Error('size');
    for (const asset of result.assets) {
      const mime = attachmentMime(asset.name, asset.mimeType);
      if (!mime) throw Error('format');
      const file = new File(asset.uri);
      const limit = 25 * 1024 * 1024;
      const reported = file.size || asset.size;
      if (!reported || reported < 0 || size + reported > limit) throw Error('size');
      const base64 = await file.base64();
      const bytes = base64.length * 3 / 4 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
      size += bytes;
      if (!bytes || size > limit) throw Error('size');
      files.push({ name: asset.name, mime, size: bytes, base64 });
    }
    return files;
  } finally {
    for (const asset of result.assets) {
      if (Platform.OS === 'ios' && asset.uri.startsWith(Paths.cache.uri)) {
        try { new File(asset.uri).delete(); } catch { /* Only remove copies in the app cache. */ }
      }
    }
  }
}
