'use strict';

(() => {
  // rclone v1.70.3 backend/crypt/cipher.go: obfuscateSegment/deobfuscateSegment.
  function unrotate(offset, size, direction, period) {
    return (offset + size - (direction % period + 1)) % size;
  }

  self.restoreCryptFilename = function (encryptedBasename, nameKey) {
    if (typeof encryptedBasename !== 'string' || !(nameKey instanceof Uint8Array) || nameKey.length !== 32) return null;
    // The !. prefix carries raw non-UTF-8 bytes, which a JS string cannot restore.
    const prefix = /^(0|[1-9][0-9]{0,2})\./.exec(encryptedBasename);
    if (!prefix || Number(prefix[1]) > 255 || /-v\d{4}-\d\d-\d\d-\d{6}-\d{3}(?:\.|$)/.test(encryptedBasename)) return null;
    const seed = Number(prefix[1]);
    let direction = seed;
    for (const byte of nameKey) direction += byte;

    let result = '', sum = 0, quoted = false;
    for (const char of encryptedBasename.slice(prefix[0].length)) {
      let n = char.codePointAt(0);
      if (quoted) {
        // A valid scalar rotated within its aligned 256-code-point page remains
        // a scalar, so the only quote emitted for valid Unicode is doubled '!'.
        if (char !== '!') return null;
        quoted = false;
      } else if (char === '!') {
        quoted = true;
        continue;
      } else if (n >= 48 && n <= 57) {
        n = 48 + unrotate(n - 48, 10, direction, 9);
      } else if ((n >= 65 && n <= 90) || (n >= 97 && n <= 122)) {
        const pos = unrotate(n - (n >= 97 ? 71 : 65), 52, direction, 25);
        n = (pos >= 26 ? 71 : 65) + pos;
      } else if (n >= 0xa0 && n <= 0xff) {
        n = 0xa0 + unrotate(n - 0xa0, 96, direction, 95);
      } else if (n >= 0x100) {
        n = (n & ~255) + unrotate(n & 255, 256, direction, 127);
      }
      result += String.fromCodePoint(n);
      sum = (sum + n) & 255;
    }

    // The seed is a consistency check, not authentication. Fail closed on
    // path syntax, Windows device names, and invisible control characters.
    if (quoted || !result || sum !== seed || /[<>:"/\\|?*\p{Cc}\p{Cs}\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(result) ||
        /[ .]$/.test(result) || /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9\u00b9\u00b2\u00b3]) *(?:\.|$)/i.test(result)) return null;
    return result;
  };
})();
