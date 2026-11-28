(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const modes = {
    base: ['编码', '解码', 'UTF-8 文本编码，可直接还原，不提供保密性。'],
    aes: ['加密', '解密', '口令不会保存。解密需要相同口令及本工具生成的完整密文。'],
    js: ['混淆 JS', '', '缩短局部变量名，保留公共名称。混淆不是加密，代码不会执行。'],
  };
  modes.rsa = ['公钥加密', '私钥解密', 'RSA-OAEP · SHA-256。私钥仅在当前页面保留，请勿分享。'];
  modes.openlist = ['', '', '仅限 OpenList Crypt 格式，使用原始主密码和原始盐值，不接受设置栏的掩码字符串。'];
  let fileWorker, downloadUrl, readyName;
  function resetFileResult() {
    readyName = null;
    $('batchErrors').hidden = true;
    $('batchDetails').textContent = '';
    $('decryptFile').textContent = $('fileKind').value === 'folder' ? '选择输出目录并解密' : '解密文件';
    fileWorker?.terminate();
    fileWorker = null;
    $('decryptFile').disabled = false;
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = null;
    $('saveFile').hidden = true;
    $('saveFile').removeAttribute('href');
    say('');
  }
  const canStream = window.isSecureContext && typeof window.showSaveFilePicker === 'function';
  function lockLarge(locked) {
    busy = locked;
    document.querySelectorAll('[data-mode], #fileKind, #cryptFolder, #cryptFile, #cryptPassword, #cryptSalt, #decryptFile').forEach(el => el.disabled = locked);
    $('largeFile').disabled = locked || !canStream;
  }
  $('largeFile').disabled = !canStream;
  $('largeFile').onchange = () => {
    resetFileResult();
    $('fileLimit').textContent = $('largeFile').checked ? '大文件模式：分块写入新文件。' : '普通模式：上限 32 MiB。';
  };
  if (!canStream) $('fileLimit').textContent = '普通模式：上限 32 MiB。大文件模式需要支持本地保存的浏览器，例如桌面 Chrome 或 Edge（HTTPS 或 localhost）。';
  const ordinaryHint = () => canStream ? ($('largeFile').checked ? '大文件模式：分块写入新文件。' : '普通模式：上限 32 MiB。') : '普通模式：上限 32 MiB。大文件模式需要桌面 Chrome 或 Edge。';
  function updateKind() {
    const folder = $('fileKind').value === 'folder';
    $('singleInput').hidden = $('largeOption').hidden = folder;
    $('folderInput').hidden = !folder;
    $('fileLimit').textContent = folder ? (typeof window.showDirectoryPicker === 'function' ? `已选 ${$('cryptFolder').files.length} 个文件` : '目录保存需要桌面 Chrome 或 Edge（HTTPS 或 localhost）。') : ordinaryHint();
    resetFileResult();
  }
  $('fileKind').onchange = $('cryptFolder').onchange = updateKind;
  async function decryptFolder() {
    const files = Array.from($('cryptFolder').files);
    const password = $('cryptPassword').value, salt = $('cryptSalt').value;
    if (!window.showDirectoryPicker) return say('当前浏览器不支持保存目录。', true);
    if (!files.length || !password) return say('请选择非空目录并输入主密码。', true);
    if ([password, salt].some(s => s.startsWith('__Obfuscated__'))) return say('请输入原始值，不是配置掩码。', true);
    resetFileResult();
    lockLarge(true);
    try {
      const destination = await window.showDirectoryPicker({mode:'readwrite', id:'openlist-output'});
      const batch = await decryptOpenListFolder(files, destination, password, salt, say);
      say(`已保存 ${batch.saved} 个，失败 ${batch.failed} 个。输出目录：${batch.folderName}`, batch.failed > 0);
      if (batch.errors.length) {
        $('batchDetails').textContent = batch.errors.join('\n');
        $('batchErrors').hidden = false;
      }
    } catch (err) {
      say(err.name === 'AbortError' ? '已取消。' : err.message || '目录解密失败。', err.name !== 'AbortError');
    } finally { lockLarge(false); }
  }
  async function decryptFile() {
    if ($('fileKind').value === 'folder') return decryptFolder();
    const suggestedName = readyName;
    resetFileResult();
    const file = $('cryptFile').files[0];
    const password = $('cryptPassword').value, salt = $('cryptSalt').value;
    if (!file || !password) return say('请选择加密文件并输入原主密码。', true);
    const large = canStream && $('largeFile').checked;
    if (!large && file.size > 32 * 1024 * 1024) return say(canStream ? '超过 32 MiB，请勾选大文件模式。' : '当前浏览器不支持大文件模式。', true);
    if ([password, salt].some(s => s.startsWith('__Obfuscated__'))) return say('请输入原始值，不是配置掩码。', true);
    try {
      let destination;
      if (large) {
        lockLarge(true);
        if (suggestedName) {
          destination = await window.showSaveFilePicker({suggestedName});
          if ((await destination.getFile()).size !== 0) throw new Error('请选择新的空文件，以免覆盖原文件。');
        }
      }
      fileWorker = new Worker('openlist-worker.js');
      $('decryptFile').disabled = true;
      say('正在解密文件…');
      fileWorker.onmessage = ({data}) => {
        if (typeof data.progress === 'number') { say(`正在解密：${data.progress}%`); return; }
        resetFileResult();
        if (large) lockLarge(false);
        if (data.error) return say(data.error, true);
        if (large && !destination && data.suggestedName) {
          readyName = data.suggestedName;
          $('decryptFile').textContent = '选择位置并保存';
          return say(`建议文件名：${readyName}`);
        }
        if (data.saved) return say(`文件已保存：${destination.name}`);
        if (!(data.blob instanceof Blob)) return say('解密失败。', true);
        downloadUrl = URL.createObjectURL(data.blob);
        $('saveFile').href = downloadUrl;
        $('saveFile').download = data.suggestedName || 'decrypted.bin';
        $('saveFile').hidden = false;
        say(data.blob.size ? '文件内容已解密。' : '文件为空，无法验证口令。');
      };
      fileWorker.onerror = () => { resetFileResult(); if (large) lockLarge(false); say('文件处理器加载失败。', true); };
      fileWorker.postMessage({file, password, salt, destination, inspectName: large && !destination});
    } catch (err) {
      resetFileResult();
      if (large) lockLarge(false);
      if (err.name === 'AbortError') say('已取消保存。');
      else say(err.message || '无法启动文件处理器。', true);
    }
  }
  $('decryptFile').onclick = decryptFile;
  $('cryptFile').onchange = $('cryptPassword').oninput = $('cryptSalt').oninput = resetFileResult;
  let mode = 'base';
  let busy = false;
  let revision = 0;
  function say(text, error = false) {
    $('message').textContent = text;
    $('message').classList.toggle('error', error);
  }
  function output(value, done = false) {
    $('result').value = value;
    $('copy').disabled = $('reuse').disabled = !done;
  }
  function invalidate() { revision++; output(''); say(''); }
  function select(next) {
    if (busy || next === mode) return;
    resetFileResult();
    if (mode === 'openlist') {
      $('cryptPassword').value = $('cryptSalt').value = $('cryptFile').value = '';
      $('cryptFolder').value = '';
      updateKind();
    }
    mode = next;
    $('filePanel').hidden = mode !== 'openlist';
    $('textPanels').hidden = mode === 'openlist';
    invalidate();
    for (const b of document.querySelectorAll('[data-mode]')) {
      const active = b.dataset.mode === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    }
    const [forward, reverse, note] = modes[mode];
    $('note').textContent = note;
    $('forward').textContent = forward;
    $('reverse').hidden = !reverse;
    $('reverse').textContent = reverse;
    $('rsaSettings').hidden = mode !== 'rsa';
    $('settings').hidden = mode !== 'aes';
    if (mode !== 'aes') $('pass').value = '';
  }
  function minify(source) {
    return new Promise((resolve, reject) => {
      const worker = new Worker('js-worker.js');
      const stop = () => { clearTimeout(timer); worker.terminate(); };
      const timer = setTimeout(() => { stop(); reject(new Error('代码处理超时，请缩短输入。')); }, 30000);
      worker.onmessage = ({data}) => { stop(); data.error ? reject(new Error(data.error)) : resolve(data.code); };
      worker.onerror = () => { stop(); reject(new Error('无法加载本地 JS 处理器，请经 HTTPS 或 localhost 打开页面。')); };
      worker.postMessage(source);
    });
  }
  async function run(reverse) {
    if (busy) return;
    const text = $('source').value;
    output('');
    if (!text.length) { say('请输入内容。', true); $('source').focus(); return; }
    if (mode === 'aes' && !$('pass').value) { say('请输入口令。', true); $('pass').focus(); return; }
    const version = revision;
    const controls = document.querySelectorAll('[data-mode], #forward, #reverse');
    busy = true;
    controls.forEach(b => b.disabled = true);
    say('处理中…');
    try {
      let value;
      if (mode === 'js') value = await minify(text);
      else if (mode === 'rsa') value = await toolboxRSA.transform(text, $(reverse ? 'rsaPrivate' : 'rsaPublic').value, reverse);
      else if (mode === 'base') value = reverse ? toolboxCodec.decode(text) : toolboxCodec.encode(text);
      else value = reverse ? await toolboxCodec.decrypt(text, $('pass').value) : await toolboxCodec.encrypt(text, $('pass').value, Number($('bits').value));
      if (version === revision) { output(value, true); say('处理完成。'); }
    } catch (e) {
      if (version === revision) say(e.message || '处理失败。', true);
    } finally { busy = false; controls.forEach(b => b.disabled = false); }
  }
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => select(b.dataset.mode));
  $('rsaPublic').oninput = $('rsaPrivate').oninput = invalidate;
  $('rsaGenerate').onclick = async () => {
    if (busy) return;
    if (($('rsaPublic').value || $('rsaPrivate').value) && !confirm('替换当前密钥对？原私钥不会保留。')) return;
    const controls = document.querySelectorAll('[data-mode], #rsaGenerate, #rsaPublic, #rsaPrivate, #forward, #reverse');
    busy = true;
    controls.forEach(el => el.disabled = true);
    invalidate();
    say('正在生成密钥…');
    try {
      const pair = await toolboxRSA.generate();
      $('rsaPublic').value = pair.publicKey;
      $('rsaPrivate').value = pair.privateKey;
      say('密钥已生成。');
    } catch (err) { say(err.message, true); }
    finally { busy = false; controls.forEach(el => el.disabled = false); }
  };
  $('source').oninput = $('pass').oninput = $('bits').onchange = invalidate;
  $('forward').onclick = () => run(false);
  $('reverse').onclick = () => run(true);
  $('reuse').onclick = () => { $('source').value = $('result').value; invalidate(); $('source').focus(); };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('result').value); say('已复制。'); }
    catch { $('result').focus(); $('result').select(); say('结果已选中，请手动复制。'); }
  };
})();
