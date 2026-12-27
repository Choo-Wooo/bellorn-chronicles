(() => {
  'use strict';
  for (const list of document.querySelectorAll('.dl-tabs')) {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    function select(tab) {
      for (const item of tabs) {
        const active = item === tab;
        item.setAttribute('aria-selected', String(active));
        item.tabIndex = active ? 0 : -1;
        document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
      }
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', event => {
        const offsets = {ArrowLeft:(i+tabs.length-1)%tabs.length, ArrowRight:(i+1)%tabs.length, Home:0, End:tabs.length-1};
        if (!(event.key in offsets)) return;
        event.preventDefault();
        const next = tabs[offsets[event.key]];
        select(next);
        next.focus();
      });
    });
  }
  const checks = [...document.querySelectorAll('.dl-checks input')];
  const key = 'bellorn-onboarding-0201';
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) checks.forEach(box => {box.checked = saved.includes(box.value);});
  } catch {}
  function updateProgress() {
    const selected = checks.filter(box => box.checked).map(box => box.value);
    document.getElementById('check-progress').value = selected.length;
    document.getElementById('check-count').textContent = selected.length + ' / ' + checks.length + ' 완료';
    try {localStorage.setItem(key, JSON.stringify(selected));} catch {}
  }
  checks.forEach(box => box.addEventListener('change', updateProgress));
  updateProgress();

  const address = document.getElementById('join-address');
  const toast = document.getElementById('dl-toast');
  let timer;
  function notify(text) {
    toast.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => {toast.textContent = '';}, 4200);
  }
  function copySelection() {
    const range = document.createRange();
    range.selectNodeContents(address);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    let copied = false;
    try {copied = document.execCommand('copy');} catch {}
    if (copied) selection.removeAllRanges();
    return copied;
  }
  for (const button of document.querySelectorAll('[data-copy-address]')) {
    button.addEventListener('click', async () => {
      let copied = false;
      try {
        await navigator.clipboard.writeText(address.textContent);
        copied = true;
      } catch {copied = copySelection();}
      if (!copied) address.scrollIntoView({block:'center'});
      notify(copied ? '서버 주소를 복사했습니다.' : '선택된 주소를 Ctrl+C 또는 ⌘C로 복사하세요.');
    });
  }

  // Keep displayed launcher & pack version labels automatically synced with R2 manifest.
  const RELEASE_API = 'https://bellorn-prereg.bellorn-chronicles.workers.dev/api/latest-release';
  fetch(RELEASE_API, { method: 'GET', mode: 'cors', cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || !data.ok) return;
      const lv = data.launcherVersion;
      const pv = data.packVersion;
      if (lv && pv) {
        for (const el of document.querySelectorAll('[data-release-badge]')) {
          el.textContent = `LAUNCHER ${lv} · PACK ${pv}`;
        }
      }
      if (lv) {
        for (const el of document.querySelectorAll('[data-release-title]')) {
          el.textContent = `Bellorn Chronicles Launcher v${lv}`;
        }
        for (const el of document.querySelectorAll('[data-release-tag]')) {
          el.textContent = `launcher-v${lv}`;
        }
      }
      if (data.files) {
        for (const el of document.querySelectorAll('[data-release-file]')) {
          const name = data.files[el.dataset.releaseFile];
          if (name) el.textContent = name;
        }
      }
      if (data.serverAddress) {
        for (const el of document.querySelectorAll('[data-release-address]')) {
          el.textContent = data.serverAddress;
        }
      }
    })
    .catch(() => {});
})();
