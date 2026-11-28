'use strict';
importScripts('vendor/terser.min.js', 'vendor/obfuscate.js');
self.onmessage = async ({data}) => {
  try {
    self.postMessage({code: await self.obfuscateJavaScript(data)});
  } catch (err) {
    self.postMessage({error: `JS 解析失败${err.line ? `（第 ${err.line} 行）` : ''}：${err.message}`});
  }
};
