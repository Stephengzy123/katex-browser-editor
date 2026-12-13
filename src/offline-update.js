(() => {
  const build = Number(document.currentScript.dataset.build);
  const notice = document.getElementById('editor-update');
  let checking = false;

  async function checkForUpdate() {
    if (checking || !notice.hidden || !navigator.onLine) return;
    checking = true;
    try {
      const response = await fetch('https://stephengzy123.github.io/katex-browser-editor/version.json', {
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      if (!response.ok) return;
      const { version } = await response.json();
      if (Number.isSafeInteger(version) && version > build) notice.hidden = false;
    } catch {
      // Connectivity is optional for the standalone editor.
    } finally {
      checking = false;
    }
  }

  window.addEventListener('online', checkForUpdate);
  setInterval(checkForUpdate, 24 * 60 * 60 * 1000);
  checkForUpdate();
})();
