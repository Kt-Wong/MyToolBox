'use strict';
importScripts('openlist-lib/scrypt.js', 'openlist-lib/nacl-fast.js', 'openlist-name.js');

const maxFileSize = 32 * 1024 * 1024;
const headerSize = 32;
const blockSize = 65536 + 16;
const magic = [82, 67, 76, 79, 78, 69, 0, 0];
const defaultSalt = Uint8Array.of(0xa8, 0x0d, 0xf4, 0x3a, 0x8f, 0xbd, 0x03, 0x08,
  0xa7, 0xca, 0xb8, 0x3e, 0x58, 0x1f, 0x86, 0xb1);
let busy = false;

function suggestName(basename, nameKey, plain) {
  const starts = (...bytes) => bytes.every((b, i) => plain[i] === b);
  let ext;
  if (starts(0xff, 0xd8, 0xff)) ext = 'jpg';
  else if (starts(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10)) ext = 'png';
  else if (starts(71, 73, 70, 56, 55, 97) || starts(71, 73, 70, 56, 57, 97)) ext = 'gif';
  else if (starts(82, 73, 70, 70) && String.fromCharCode(...plain.subarray(8, 12)) === 'WEBP') ext = 'webp';

  const name = self.restoreCryptFilename(basename, nameKey);
  if (!name || name.startsWith('.') || name.length > 240 ||
      /\.(?:exe|com|scr|msi|bat|cmd|ps1|vbs|js|jse|wsf|hta|lnk|url|desktop|app|sh|html?|svg)$/i.test(name)) {
    return `decrypted.${ext || 'bin'}`;
  }
  const suffix = name.split('.').pop().toLowerCase();
  if (!ext || (name.includes('.') && (suffix === ext || (ext === 'jpg' && suffix === 'jpeg')))) return name;
  return `${name.replace(/\.[^.]*$/, '')}.${ext}`;
}

async function decrypt({file, password, salt = '', destination, inspectName = false}) {
  if (!(file instanceof File)) throw new Error('请选择加密文件。');
  if (typeof password !== 'string' || !password || typeof salt !== 'string') {
    throw new Error('请输入原始主密码；如原配置设有盐值，请输入原始盐值。');
  }
  if (password.length > 65536 || salt.length > 65536) throw new Error('密码或盐值过长。');
  const streaming = destination !== undefined;
  if (inspectName && streaming) throw new Error('无法同时检查文件名和写入文件。');
  if (streaming && typeof destination?.createWritable !== 'function') throw new Error('保存位置无效。');
  if (!streaming && !inspectName && file.size > maxFileSize) throw new Error('密文超过 32 MiB，请改用大文件模式。');
  const header = new Uint8Array(await file.slice(0, headerSize).arrayBuffer());
  if (header.length !== headerSize || !magic.every((b, i) => header[i] === b)) {
    throw new Error('不是有效的 OpenList Crypt 加密文件。');
  }
  // A header alone represents an empty file; there is no tag to verify credentials.
  if (file.size === headerSize) {
    if (streaming || inspectName) throw new Error('空文件没有可验证的数据块，无法确认密码。');
    return {blob: new Blob([]), suggestedName: 'decrypted.bin'};
  }
  const tail = (file.size - headerSize) % blockSize;
  if (tail && tail <= 16) throw new Error('加密文件最后一块不完整，可能已损坏。');

  const nonce = header.subarray(8);
  const encoder = new TextEncoder();
  const pw = encoder.encode(password);
  const saltBytes = salt ? encoder.encode(salt) : defaultSalt;
  let key;
  try {
    // The first 64 bytes of rclone's scrypt output contain the content and name keys.
    key = self.scrypt.syncScrypt(pw, saltBytes, 16384, 8, 1, 64);
  } finally {
    pw.fill(0);
    if (saltBytes !== defaultSalt) saltBytes.fill(0);
  }
  const parts = [];
  let suggestedName;
  let writable;
  let lastProgressTime = -Infinity;
  let lastPercent = -1;
  try {
    if (streaming) writable = await destination.createWritable();
    for (let pos = headerSize; pos < file.size; pos += blockSize) {
      const box = new Uint8Array(await file.slice(pos, pos + blockSize).arrayBuffer());
      const plain = self.nacl.secretbox.open(box, nonce, key.subarray(0, 32));
      if (!plain) throw new Error('验证失败：密码或盐值不正确，或文件已损坏。');
      try {
        if (!streaming && pos === headerSize) {
          suggestedName = suggestName(file.name, key.subarray(32, 64), plain);
          if (inspectName) return {suggestedName};
        }
        if (streaming) await writable.write(plain);
        else parts.push(new Blob([plain]));
      } finally {
        plain.fill(0);
      }
      if (streaming) {
        const percent = Math.floor(100 * (pos - headerSize + box.length) / (file.size - headerSize));
        const now = performance.now();
        if (percent < 100 && percent > lastPercent && now - lastProgressTime >= 100) {
          self.postMessage({progress: percent});
          lastProgressTime = now;
          lastPercent = percent;
        }
      }
      // Increment the 192-bit little-endian block nonce, propagating carry.
      for (let i = 0; i < nonce.length; i++) {
        nonce[i]++;
        if (nonce[i] !== 0) break;
      }
    }
    if (!streaming) return {blob: new Blob(parts, {type: 'application/octet-stream'}), suggestedName};
    await writable.close();
    writable = undefined;
    self.postMessage({progress: 100});
    return {saved: true};
  } catch (err) {
    // An already errored stream can reject abort; preserve the original failure.
    if (writable) await writable.abort().catch(() => {});
    throw err;
  } finally {
    key.fill(0);
  }
}

self.onmessage = async ({data}) => {
  if (busy) return self.postMessage({error: '正在处理另一个文件，请稍候。'});
  busy = true;
  try {
    self.postMessage(await decrypt(data || {}));
  } catch (err) {
    self.postMessage({error: err.message || '文件解密失败。'});
  } finally {
    busy = false;
  }
};
