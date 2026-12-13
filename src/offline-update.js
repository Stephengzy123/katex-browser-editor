(() => {
  const {build, digest} = document.currentScript.dataset;
  const base = 'https://stephengzy123.github.io/katex-browser-editor/';
  const filename = 'KaTeX Editor.html';
  const notice = document.getElementById('editor-update');
  const message = document.getElementById('update-message');
  const update = document.getElementById('update-now');
  const copy = document.getElementById('download-update');
  const later = document.getElementById('update-later');
  const canReplace = location.protocol === 'file:' && typeof window.showOpenFilePicker === 'function';
  const options = {cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'};
  let checking = false;
  let release;
  let dismissed;

  async function checkForUpdate() {
    if (checking || !notice.hidden || !navigator.onLine) return;
    checking = true;
    try {
      const response = await fetch(base+'version.json', options);
      if (!response.ok) return;
      const data = await response.json();
      if (!Number.isSafeInteger(data.version) || data.version <= Number(build) ||
          data.version === dismissed || !/^[a-f0-9]{64}$/.test(data.digest)) return;
      release = data;
      notice.hidden = false;
      copy.hidden = !canReplace;
      message.textContent = canReplace
        ? 'Update available. Select this editor file to replace it and reload.'
        : 'Update available. Download the latest editor to open it locally.';
    } catch {
      // Connectivity is optional for the standalone editor.
    } finally {
      checking = false;
    }
  }

  async function verify(html, version, expected) {
    // Hash the same template as build-offline.py, before the build metadata was filled in.
    const marker = 'data-build="'+version+'" data-digest="'+expected+'"';
    if (!html.includes(marker)) return false;
    const template = html.replace(marker, 'data-build="BUILD_VERSION" data-digest="BUILD_DIGEST"');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(template));
    return Array.from(new Uint8Array(bytes), byte=>byte.toString(16).padStart(2,'0')).join('') === expected;
  }

  async function readEditor(handle) {
    // Reacquire the File snapshot if the picker returned a temporarily unreadable file.
    for (let attempt=0; ; attempt++) {
      try {
        const file = await handle.getFile();
        const text = await file.text();
        if (text || attempt===2) return text;
      } catch (error) {
        if (attempt===2 || !['NotReadableError','NotFoundError'].includes(error.name)) throw error;
      }
      await new Promise(resolve=>setTimeout(resolve,150*(attempt+1)));
    }
  }

  async function install(replace) {
    update.disabled = copy.disabled = later.disabled = true;
    let error = 'Could not open this file for writing. Try downloading a copy.';
    try {
      let handle;
      if (replace) {
        [handle] = await window.showOpenFilePicker({
          types:[{description:'KaTeX editor',accept:{'text/html':['.html','.htm']}}]
        });
        if (handle.name !== decodeURIComponent(location.pathname.split('/').pop())) {
          message.textContent = 'Select the editor file you have open.';
          return;
        }
        if (await handle.requestPermission({mode:'readwrite'}) !== 'granted') throw Error();
      }
      error = 'Could not verify the download. Check your connection and try again.';
      const response = await fetch(base+encodeURIComponent(filename),options);
      if (!response.ok) throw Error();
      const html = await response.text();
      if (!await verify(html,release.version,release.digest)) throw Error();
      if (!handle) {
        const link = document.createElement('a');
        link.download = filename;
        link.href = URL.createObjectURL(new Blob([html],{type:'text/html'}));
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        message.textContent = 'Open the downloaded file to use the update.';
        return;
      }
      error = 'Could not read the selected file. Check that it is available locally and try again.';
      const current = await readEditor(handle);
      if (!current) throw Error();
      if (current === html) {
        error = 'Export your workspace before reloading because saving failed.';
        if (!await save()) throw Error();
        location.reload();
        return;
      }
      if (!await verify(current,build,digest)) {
        message.textContent = 'The selected file does not match this editor build. Select the original file.';
        return;
      }
      error = 'Could not replace the editor. Try downloading a copy.';
      const writer = await handle.createWritable();
      try {
        await writer.write(html);
        await writer.close();
      } catch (failure) {
        await writer.abort().catch(()=>{});
        throw failure;
      }
      error = 'Updated on disk. Export your workspace before reloading because saving failed.';
      document.body.inert = true;
      try {
        if (!await save()) throw Error();
        location.reload();
      } finally {
        document.body.inert = false;
      }
    } catch (failure) {
      if (failure.name !== 'AbortError') message.textContent = error;
    } finally {
      update.disabled = copy.disabled = later.disabled = false;
    }
  }

  update.onclick = () => install(canReplace);
  copy.onclick = () => install(false);
  later.onclick = () => {
    dismissed = release.version;
    notice.hidden = true;
  };
  window.addEventListener('online', checkForUpdate);
  setInterval(checkForUpdate, 24 * 60 * 60 * 1000);
  checkForUpdate();
})();
