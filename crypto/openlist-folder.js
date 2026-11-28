(() => {
  'use strict';

  const workerURL = new URL('openlist-worker.js', document.currentScript.src).href;
  const encoder = new TextEncoder();

  function component(value, budget = 220) {
    const clean = value.normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '_');
    let name = '';
    for (const ch of clean) {
      budget -= encoder.encode(ch).length;
      if (budget < 0) break;
      name += ch;
    }
    name = name.trim().replace(/[. ]+$/, '') || '_';
    if (/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[1-9¹²³]) *(?:\.|$)/i.test(name)) name = '_' + name;
    return name;
  }

  async function createUnique(parent, base, directory) {
    const dot = directory ? -1 : base.lastIndexOf('.');
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot) : '';
    const method = directory ? 'getDirectoryHandle' : 'getFileHandle';
    for (let i = 1; ; i++) {
      const name = i === 1 ? base : `${stem} (${i})${ext}`;
      try {
        await parent[method](name);
      } catch (err) {
        if (err.name === 'TypeMismatchError') continue;
        if (err.name !== 'NotFoundError') throw err;
        return parent[method](name, {create: true});
      }
    }
  }

  function request(worker, message, progress) {
    return new Promise((resolve, reject) => {
      worker.onerror = event => reject(new Error(event.message || '解密线程出错'));
      worker.onmessageerror = () => reject(new Error('无法读取解密结果'));
      worker.onmessage = ({data}) => {
        if (typeof data?.progress === 'number') progress?.(data.progress);
        else if (data?.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.postMessage(message);
    });
  }

  globalThis.decryptOpenListFolder = async function (files, outputDirectoryHandle, password, salt = '', onProgress) {
    const list = Array.from(files);
    const source = list[0]?.webkitRelativePath?.split('/')[0] || 'OpenList';
    // No exclusive-create flag exists; isolate concurrent batches in random roots.
    const base = component(source, 160) + '-解密-' + crypto.randomUUID();
    const root = await createUnique(outputDirectoryHandle, base, true);
    const result = {saved: 0, failed: 0, folderName: root.name, errors: []};
    const dirs = new Map([['', root]]);
    for (const [index, file] of list.entries()) {
      const path = file.webkitRelativePath || file.name;
      const report = status => onProgress?.(`【${index + 1}/${list.length}】${path}：${status}`);
      let worker, destination, parent = root;
      try {
        const parts = path.split('/');
        if (parts.shift() !== source || parts.pop() !== file.name || parts.some(p => !p || p === '.' || p === '..')) {
          throw new Error('无效的相对路径');
        }
        report('正在检查文件');
        worker = new Worker(workerURL);
        const args = {file, password, salt};
        const probe = await request(worker, {...args, inspectName: true});
        if (!probe?.suggestedName) throw new Error('无法确定解密文件名');
        let key = '';
        for (const part of parts) {
          key += '/' + part;
          if (!dirs.has(key)) dirs.set(key, await createUnique(parent, component(part), true));
          parent = dirs.get(key);
        }
        destination = await createUnique(parent, component(probe.suggestedName), false);
        const reply = await request(worker, {...args, destination}, n => report(`正在解密 ${n}%`));
        if (!reply?.saved) throw new Error('文件未保存');
        result.saved++;
      } catch (err) {
        let reason = err.message || String(err);
        if (destination) {
          try {
            await parent.removeEntry(destination.name);
          } catch (cleanup) {
            reason += `；清理失败：${cleanup.message}`;
          }
        }
        result.failed++;
        result.errors.push(`${path}：${reason}`);
        report('解密失败');
      } finally {
        worker?.terminate();
      }
    }
    onProgress?.(`处理完成：已保存 ${result.saved} 个文件，失败 ${result.failed} 个`);
    return result;
  };
})();
