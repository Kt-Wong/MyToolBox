(() => {
  'use strict';
  const algorithm = {name: 'RSA-OAEP', hash: 'SHA-256'};
  const b64 = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  function pem(label, buffer) {
    return `-----BEGIN ${label}-----\n${b64(buffer).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----`;
  }
  function api() {
    if (!globalThis.crypto?.subtle) throw new Error('RSA 需要 HTTPS 或 localhost。');
    return crypto.subtle;
  }
  async function generate() {
    const keys = await api().generateKey({...algorithm, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1])}, true, ['encrypt', 'decrypt']);
    return {publicKey: pem('PUBLIC KEY', await api().exportKey('spki', keys.publicKey)), privateKey: pem('PRIVATE KEY', await api().exportKey('pkcs8', keys.privateKey))};
  }
  async function transform(text, keyText, decrypt) {
    const label = decrypt ? 'PRIVATE KEY' : 'PUBLIC KEY';
    const block = keyText.trim().match(new RegExp(`^-----BEGIN ${label}-----\\s+([A-Za-z0-9+/=\\s]+)\\s+-----END ${label}-----$`));
    if (!block) throw new Error(`请输入 ${label} 格式的 PEM。`);
    const subtle = api();
    let key;
    try { key = await subtle.importKey(decrypt ? 'pkcs8' : 'spki', bytes(block[1]), algorithm, false, [decrypt ? 'decrypt' : 'encrypt']); }
    catch { throw new Error('RSA 密钥格式无效。'); }
    const size = Math.ceil(key.algorithm.modulusLength / 8);
    if (size < 256) throw new Error('请使用至少 2048 位的密钥。');
    if (!decrypt) {
      const message = new TextEncoder().encode(text);
      if (message.length > size - 66) throw new Error(`此密钥最多加密 ${size - 66} 个 UTF-8 字节；当前为 ${message.length}。`);
      return b64(await subtle.encrypt(algorithm, key, message));
    }
    try {
      const cipher = bytes(text);
      if (cipher.length !== size) throw new Error();
      return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(await subtle.decrypt(algorithm, key, cipher));
    } catch { throw new Error('解密失败，请核对私钥、密文和 OAEP SHA-256 参数。'); }
  }
  globalThis.toolboxRSA = Object.freeze({generate, transform});
})();
