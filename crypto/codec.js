(() => {
  'use strict';

  const MAX_BYTES = 1024 * 1024;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const TAG_BYTES = 16;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const encodedSize = bytes => 4 * Math.ceil(bytes / 3);

  function utf8(text, limit) {
    if (typeof text !== 'string') throw new TypeError('请输入文本。');
    if (text.length > limit) throw new RangeError('文本超过 1 MiB 上限。');
    // TextEncoder would silently replace unpaired UTF-16 surrogates.
    if (/[\uD800-\uDFFF]/u.test(text)) throw new TypeError('文本包含无效的 Unicode 字符。');
    const bytes = encoder.encode(text);
    if (bytes.length > limit) throw new RangeError('文本超过 1 MiB 上限。');
    return bytes;
  }

  function base64(bytes) {
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 8192) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    }
    return btoa(chunks.join(''));
  }

  function parse64(value, limit) {
    if (typeof value !== 'string' || value.length > encodedSize(limit) || value.length % 4) {
      throw new TypeError('Base64 长度不正确，请检查是否复制完整。');
    }
    const binary = atob(value);
    // Reject whitespace, omitted padding and nonzero unused padding bits.
    if (binary.length > limit || btoa(binary) !== value) throw new TypeError('Base64 字符或末尾填充不正确。');
    return Uint8Array.from(binary, c => c.charCodeAt(0));
  }

  function encode(text) { return base64(utf8(text, MAX_BYTES)); }
  function decode(str) {
    let value = str.replace(/[\t\n\r\f ]/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!value || value.length > encodedSize(MAX_BYTES) || value.length % 4 === 1) {
      throw new TypeError('Base64 长度不正确，请检查是否复制完整。');
    }
    if (!value.includes('=')) value += '='.repeat((4 - value.length % 4) % 4);
    let bytes;
    try { bytes = parse64(value, MAX_BYTES); }
    catch { throw new TypeError('Base64 字符或末尾填充不正确。'); }
    try { return decoder.decode(bytes); }
    catch { throw new TypeError('Base64 有效，但解出的字节不是 UTF-8 文本。'); }
  }

  async function derive(password, salt, bits, usage) {
    const raw = utf8(password, MAX_BYTES);
    if (!raw.length) throw new TypeError('请输入口令。');
    try {
      const material = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
      return await crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt }, material,
        { name: 'AES-GCM', length: bits }, false, [usage]
      );
    } finally {
      raw.fill(0);
    }
  }

  function params(header, iv) {
    return { name: 'AES-GCM', iv, additionalData: encoder.encode(header), tagLength: TAG_BYTES * 8 };
  }

  // tbx1.<key bits>.<salt>.<iv>.<ciphertext and tag>; binary fields are canonical Base64.
  async function encrypt(text, password, bits) {
    if (bits !== 128 && bits !== 256) throw new TypeError('加密强度无效。');
    const plaintext = utf8(text, MAX_BYTES);
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const header = ['tbx1', bits, base64(salt), base64(iv)].join('.');
    const key = await derive(password, salt, bits, 'encrypt');
    const sealed = await crypto.subtle.encrypt(params(header, iv), key, plaintext);
    return header + '.' + base64(new Uint8Array(sealed));
  }

  async function decrypt(str, password) {
    const headerSize = 4 + 3 + encodedSize(SALT_BYTES) + encodedSize(IV_BYTES) + 4;
    if (typeof str !== 'string' || str.length > headerSize + encodedSize(MAX_BYTES + TAG_BYTES)) {
      throw new TypeError('密文长度不正确，请确认已完整复制。');
    }
    const fields = str.split('.', 6);
    if (fields.length !== 5 || fields[0] !== 'tbx1' || !['128', '256'].includes(fields[1])) {
      throw new TypeError('这不是本工具生成的 AES 密文。');
    }
    const salt = parse64(fields[2], SALT_BYTES);
    const iv = parse64(fields[3], IV_BYTES);
    const sealed = parse64(fields[4], MAX_BYTES + TAG_BYTES);
    if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || sealed.length < TAG_BYTES) {
      throw new TypeError('密文字段不完整或已损坏。');
    }
    const header = fields.slice(0, 4).join('.');
    const key = await derive(password, salt, Number(fields[1]), 'decrypt');
    let opened;
    try { opened = await crypto.subtle.decrypt(params(header, iv), key, sealed); }
    catch { throw new TypeError('解密失败：口令错误或密文已损坏。'); }
    try { return decoder.decode(opened); }
    catch { throw new TypeError('密文已验证，但内容不是有效的 UTF-8 文本。'); }
  }

  globalThis.toolboxCodec = Object.freeze({ encode, decode, encrypt, decrypt });
})();
