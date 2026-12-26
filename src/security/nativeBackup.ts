import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, getRandomBytesAsync } from 'expo-crypto';
import type { CryptoAdapter } from './backupCrypto';
export const nativeBackupCrypto: CryptoAdapter = {
  random: getRandomBytesAsync,
  encrypt: async (plain, bytes) => {
    const key = await AESEncryptionKey.import(bytes); const sealed = await aesEncryptAsync(plain, key);
    return sealed.combined('base64');
  },
  decrypt: async (sealed, bytes) => {
    const key = await AESEncryptionKey.import(bytes);
    return aesDecryptAsync(AESSealedData.fromCombined(sealed), key);
  },
};
