// Load terser.min.js first in a classic worker.
self.obfuscateJavaScript = async function obfuscateJavaScript(source) {
  if (typeof source !== "string") throw new TypeError("Expected JavaScript source text");
  const result = await self.Terser.minify(source, {
    compress: false,
    module: false,
    toplevel: false,
    mangle: { toplevel: false, properties: false, eval: false },
    keep_fnames: true,
    keep_classnames: true,
    sourceMap: false
  });
  return result.code;
};
