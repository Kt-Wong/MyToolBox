# Terser 5.44.1

`terser.min.js` and `terser.LICENSE` are byte-for-byte copies of `package/dist/bundle.min.js` and `package/LICENSE` from [the pinned npm archive](https://registry.npmjs.org/terser/-/terser-5.44.1.tgz). The [release metadata](https://registry.npmjs.org/terser/5.44.1) identifies [upstream commit 31799cfa](https://github.com/terser/terser/commit/31799cfa56faecf99ccd6a9ae6ec82e030b8f680) and license BSD-2-Clause.

- Archive integrity: `sha512-t/R3R/n0MSwnnazuPpPNVO60LX0SKL45pyl9YlvxIdkH0Of7D5qM2EVe+yASRIlY5pZ73nclYJfNANGWPwFDZw==`
- Bundle SHA-256: `9a56763b35425aa5fbb9e66c75960b931089a3380a93507a5c7619ff55703989`
- License SHA-256: `901d0a7fcaccaae9917d165039c0473c354e5da2e0e94140dde67aad9ffb19da`

From a classic worker script in `crypto/`:

```js
importScripts('vendor/terser.min.js', 'vendor/obfuscate.js');
// Inside an async handler:
const output = await self.obfuscateJavaScript(sourceText);
```

The wrapper transforms source text without executing it. It rejects invalid syntax; handle the rejected promise. It disables compression, top-level and property mangling, and source maps (so the standalone browser path needs no source-map library). Function and class names are kept. This is local identifier mangling, not encryption.
