// This page is bundled locally. It has no network, storage, remote scripts or UI.
export const CRYPTO_ORIGIN = 'https://savia-crypto.invalid/';
export const CRYPTO_PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-savia-local-crypto'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'"></head><body><script nonce="savia-local-crypto">
(function () {
  var send = function (message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); };
  window.saviaDerive = async function (request) {
    var passwordBytes, salt, result;
    try {
      if (!request || typeof request.id !== 'string' || typeof request.password !== 'string' || request.password.length > 128 || !/^[a-f0-9]{32}$/.test(request.salt) || request.iterations !== 210000) throw new Error('Invalid request');
      passwordBytes = new TextEncoder().encode(request.password);
      request.password = '';
      salt = Uint8Array.from(request.salt.match(/../g), function (byte) { return parseInt(byte, 16); });
      var key = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveBits']);
      result = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: request.iterations }, key, 256));
      var hex = Array.from(result, function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
      send({ type: 'result', id: request.id, hex: hex });
    } catch (_) { send({ type: 'error', id: request && request.id }); }
    finally { if (passwordBytes) passwordBytes.fill(0); if (salt) salt.fill(0); if (result) result.fill(0); if (request) request.password = ''; }
  };
  send({ type: 'ready', supported: !!(window.crypto && crypto.subtle && window.TextEncoder) });
})();
</script></body></html>`;
