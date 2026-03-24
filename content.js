// content.js — injects floating button + mini popup on youtube.com/watch pages

(function () {
  'use strict';

  let popupOpen = false;
  let toastTimer = null;
  let lastUrl = location.href;

  // ── Boot ──────────────────────────────────────────────────────────────────

  function init() {
    cleanup();
    if (!location.href.includes('youtube.com/watch')) return;
    if (!extractVideoId(location.href)) return;
    injectFAB();
    injectToast();
  }

  function cleanup() {
    document.getElementById('tubeshelf-fab')?.remove();
    document.getElementById('tubeshelf-popup')?.remove();
    document.getElementById('tubeshelf-backdrop')?.remove();
    document.getElementById('tubeshelf-toast')?.remove();
    popupOpen = false;
  }

  // ── Floating button ───────────────────────────────────────────────────────

  function injectFAB() {
    const btn = document.createElement('button');
    btn.id = 'tubeshelf-fab';
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
      </svg>
      <span id="tubeshelf-fab-label">Save to Shelf</span>
    `;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      popupOpen ? closePopup() : openPopup();
    });
    document.body.appendChild(btn);
  }

  // ── Popup open/close ──────────────────────────────────────────────────────

  async function openPopup() {
    popupOpen = true;

    const backdrop = document.createElement('div');
    backdrop.id = 'tubeshelf-backdrop';
    backdrop.addEventListener('click', closePopup);
    document.body.appendChild(backdrop);

    const popup = document.createElement('div');
    popup.id = 'tubeshelf-popup';
    popup.addEventListener('click', e => e.stopPropagation());
    popup.innerHTML = buildPopupShell();
    document.body.appendChild(popup);

    document.addEventListener('keydown', onEsc);
    setupNewLibInput();
    await loadLibraries();
  }

  function closePopup() {
    document.getElementById('tubeshelf-popup')?.remove();
    document.getElementById('tubeshelf-backdrop')?.remove();
    document.removeEventListener('keydown', onEsc);
    popupOpen = false;
  }

  function onEsc(e) {
    if (e.key === 'Escape') closePopup();
  }

  // ── Popup HTML shell ──────────────────────────────────────────────────────

  function buildPopupShell() {
    const videoId = extractVideoId(location.href);
    const thumb = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    const title = document.title.replace(/\s*[-–|]\s*YouTube\s*$/i, '').trim();

    return `
      <div id="tubeshelf-popup-header">
        <img id="tubeshelf-popup-thumb" src="${thumb}" alt="" />
        <div id="tubeshelf-popup-title">${esc(title)}</div>
      </div>
      <div id="tubeshelf-popup-label">Save to library</div>
      <div id="tubeshelf-library-list">
        <div class="ts-spinner">Loading</div>
      </div>
      <div id="tubeshelf-popup-footer">
        <div id="tubeshelf-new-lib-row">
          <button id="tubeshelf-add-lib-btn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New library
          </button>
          <input id="tubeshelf-new-lib-input" type="text" maxlength="40" placeholder="Library name…" autocomplete="off" />
          <button id="tubeshelf-new-lib-confirm">Create</button>
        </div>
      </div>
    `;
  }

  // ── Load libraries into list ──────────────────────────────────────────────

  async function loadLibraries() {
    const list = document.getElementById('tubeshelf-library-list');
    if (!list) return;

    try {
      const videoId = extractVideoId(location.href);
      const [libRes, savedRes] = await Promise.all([
        msg({ action: 'GET_LIBRARIES' }),
        msg({ action: 'CHECK_VIDEO_SAVED', payload: { videoId } })
      ]);

      const libraries = libRes.libraries || [];
      const savedIn   = savedRes.savedIn   || [];

      if (libraries.length === 0) {
        list.innerHTML = '<div class="ts-spinner">No libraries yet</div>';
        return;
      }

      list.innerHTML = libraries.map(lib => `
        <div class="ts-lib-row" data-lib-id="${lib.id}">
          <span class="ts-lib-name">${esc(lib.name)}</span>
          <button
            class="ts-save-btn ${savedIn.includes(lib.id) ? 'saved' : 'unsaved'}"
            data-lib-id="${lib.id}"
            data-lib-name="${esc(lib.name)}"
          >${savedIn.includes(lib.id) ? '✓ Saved' : 'Save'}</button>
        </div>
      `).join('');

      list.querySelectorAll('.ts-save-btn.unsaved').forEach(btn => {
        btn.addEventListener('click', () => saveVideo(btn));
      });

    } catch (err) {
      list.innerHTML = '<div class="ts-spinner">Failed to load</div>';
    }
  }

  // ── Save video ────────────────────────────────────────────────────────────

  async function saveVideo(btn) {
    const libraryId   = btn.dataset.libId;
    const libraryName = btn.dataset.libName;
    const title = document.title.replace(/\s*[-–|]\s*YouTube\s*$/i, '').trim();

    btn.textContent = '…';
    btn.className = 'ts-save-btn loading';

    try {
      const res = await msg({
        action: 'ADD_VIDEO',
        payload: { libraryId, url: location.href, title }
      });

      if (!res.success) throw new Error(res.error);

      btn.textContent = '✓ Saved';
      btn.className = 'ts-save-btn saved';

      const row = btn.closest('.ts-lib-row');
      row?.classList.add('just-saved');
      row?.addEventListener('animationend', () => row.classList.remove('just-saved'), { once: true });

      showToast(`Saved to "${libraryName}"`);

    } catch (err) {
      btn.textContent = 'Save';
      btn.className = 'ts-save-btn unsaved';
      btn.addEventListener('click', () => saveVideo(btn));
      showToast(err.message || 'Could not save', true);
    }
  }

  // ── New library input ─────────────────────────────────────────────────────

  function setupNewLibInput() {
    const addBtn  = document.getElementById('tubeshelf-add-lib-btn');
    const input   = document.getElementById('tubeshelf-new-lib-input');
    const confirm = document.getElementById('tubeshelf-new-lib-confirm');

    addBtn.addEventListener('click', () => {
      addBtn.style.display = 'none';
      input.style.display = 'block';
      confirm.style.display = 'block';
      input.focus();
    });

    confirm.addEventListener('click', () => createLibrary());

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') createLibrary();
      if (e.key === 'Escape') resetNewLibInput();
    });
  }

  async function createLibrary() {
    const input = document.getElementById('tubeshelf-new-lib-input');
    const name  = input?.value.trim();
    if (!name) return;

    try {
      const res = await msg({ action: 'CREATE_LIBRARY', payload: { name } });
      if (!res.success) throw new Error(res.error);
      await loadLibraries();
      resetNewLibInput();
      showToast(`"${name}" created`);
    } catch (err) {
      showToast(err.message || 'Could not create library', true);
    }
  }

  function resetNewLibInput() {
    const addBtn  = document.getElementById('tubeshelf-add-lib-btn');
    const input   = document.getElementById('tubeshelf-new-lib-input');
    const confirm = document.getElementById('tubeshelf-new-lib-confirm');
    if (!input) return;
    input.value = '';
    input.style.display = 'none';
    confirm.style.display = 'none';
    addBtn.style.display = 'flex';
  }

  // ── Toast ─────────────────────────────────────────────────────────────────

  function injectToast() {
    const t = document.createElement('div');
    t.id = 'tubeshelf-toast';
    document.body.appendChild(t);
  }

  function showToast(message, isError = false) {
    const t = document.getElementById('tubeshelf-toast');
    if (!t) return;
    clearTimeout(toastTimer);
    t.textContent = message;
    t.className = isError ? 'error' : '';
    void t.offsetWidth;
    t.classList.add('show');
    toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
  }

  // ── SPA navigation watcher ────────────────────────────────────────────────

  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(init, 800);
    }
  }).observe(document.body, { childList: true, subtree: true });

  // ── Helpers ───────────────────────────────────────────────────────────────

  function msg(payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(payload, res => {
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        resolve(res);
      });
    });
  }

  function extractVideoId(url) {
    try {
      const u = new URL(url);
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      if (u.hostname === 'youtu.be') return u.pathname.slice(1);
      return null;
    } catch { return null; }
  }

  function esc(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Start ─────────────────────────────────────────────────────────────────

  init();

})();