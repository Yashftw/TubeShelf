// popup.js — full library UI logic

(function () {
  'use strict';

  let libraries = [];
  let activeLibId = null;
  let toastTimer = null;

  async function init() {
    await loadAll();
    bindStaticEvents();
  }

  async function loadAll(keepActive = true) {
    const res = await msg({ action: 'GET_LIBRARIES' });
    libraries = (res.libraries || []).sort((a, b) => b.createdAt - a.createdAt);
    if (!keepActive || !activeLibId || !libraries.find(l => l.id === activeLibId)) {
      activeLibId = libraries[0]?.id || null;
    }
    renderTabs();
    renderLibSelect();
    renderGrid();
    updateCount();
  }


  function renderTabs() {
    const container = document.getElementById('ts-tabs');
    container.innerHTML = libraries.map(lib => `
      <button class="ts-tab ${lib.id === activeLibId ? 'active' : ''}" data-lib-id="${lib.id}">
        ${esc(lib.name)}
      </button>
    `).join('');

    container.querySelectorAll('.ts-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeLibId = tab.dataset.libId;
        renderTabs();
        renderGrid();
        updateCount();
      });
    });
  }


  function renderLibSelect() {
    const sel = document.getElementById('ts-lib-select');
    sel.innerHTML = libraries.map(lib => `
      <option value="${lib.id}" ${lib.id === activeLibId ? 'selected' : ''}>${esc(lib.name)}</option>
    `).join('');
  }


  function renderGrid() {
    const grid  = document.getElementById('ts-video-grid');
    const empty = document.getElementById('ts-empty');
    const lib   = libraries.find(l => l.id === activeLibId);

    document.getElementById('ts-lib-count').textContent =
      lib ? `${lib.videos.length} video${lib.videos.length !== 1 ? 's' : ''}` : '';

    if (!lib || lib.videos.length === 0) {
      grid.innerHTML = '';
      empty.classList.add('visible');
      return;
    }

    empty.classList.remove('visible');
    grid.innerHTML = lib.videos.map(video => buildVideoCard(video, lib)).join('');

    grid.querySelectorAll('.ts-video-thumb-wrap').forEach(wrap => {
      wrap.addEventListener('click', () => {
        chrome.tabs.create({ url: wrap.dataset.url });
      });
    });

    grid.querySelectorAll('.ts-delete-video-btn').forEach(btn => {
      btn.addEventListener('click', () => deleteVideo(btn.dataset.videoId, lib.id));
    });

    grid.querySelectorAll('.ts-move-video-btn').forEach(btn => {
      btn.addEventListener('click', () => showMoveModal(btn.dataset.videoId, lib.id));
    });
  }

  function buildVideoCard(video, lib) {
    const date = new Date(video.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    return `
      <div class="ts-video-card">
        <div class="ts-video-thumb-wrap" data-url="${esc(video.url)}">
          <img class="ts-video-thumb" src="${esc(video.thumbnail)}" alt="" loading="lazy" />
          <div class="ts-video-play">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          </div>
        </div>
        <div class="ts-video-info">
          <div class="ts-video-title">${esc(video.title)}</div>
          <div class="ts-video-meta">
            <span class="ts-video-date">${date}</span>
            <div class="ts-video-actions">
              <button class="ts-video-btn ts-move-video-btn" data-video-id="${video.id}" title="Move to library">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </button>
              <button class="ts-video-btn ts-danger ts-delete-video-btn" data-video-id="${video.id}" title="Delete">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }


  function updateCount() {
    const total = libraries.reduce((sum, l) => sum + l.videos.length, 0);
    document.getElementById('ts-video-count').textContent = `${total} video${total !== 1 ? 's' : ''}`;
  }


  async function addVideo() {
    const urlInput   = document.getElementById('ts-url-input');
    const titleInput = document.getElementById('ts-title-input');
    const libSel     = document.getElementById('ts-lib-select');

    const url       = urlInput.value.trim();
    const title     = titleInput.value.trim();
    const libraryId = libSel.value;

    if (!url) { urlInput.focus(); return; }

    const btn = document.getElementById('ts-add-btn');
    btn.textContent = 'Saving…';
    btn.disabled = true;

    try {
      const res = await msg({ action: 'ADD_VIDEO', payload: { libraryId, url, title } });
      if (!res.success) throw new Error(res.error);

      urlInput.value   = '';
      titleInput.value = '';
      activeLibId = libraryId;
      await loadAll(true);
      showToast('Video saved!');
    } catch (err) {
      showToast(err.message || 'Could not save', true);
    } finally {
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add`;
      btn.disabled = false;
    }
  }


  async function deleteVideo(videoId, libraryId) {
    try {
      const res = await msg({ action: 'DELETE_VIDEO', payload: { libraryId, videoId } });
      if (!res.success) throw new Error(res.error);
      await loadAll();
      showToast('Video removed');
    } catch (err) {
      showToast(err.message || 'Could not delete', true);
    }
  }


  function showMoveModal(videoId, fromLibraryId) {
    const others = libraries.filter(l => l.id !== fromLibraryId);
    if (others.length === 0) { showToast('No other libraries to move to', true); return; }

    showModal(
      'Move video',
      `<label style="font-size:12px;color:#909090">Move to</label>
       <select id="ts-move-select">
         ${others.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}
       </select>`,
      async () => {
        const toLibraryId = document.getElementById('ts-move-select').value;
        const res = await msg({ action: 'MOVE_VIDEO', payload: { fromLibraryId, toLibraryId, videoId } });
        if (!res.success) throw new Error(res.error);
        await loadAll();
        showToast('Video moved');
      }
    );
  }
  function showRenameModal() {
    const lib = libraries.find(l => l.id === activeLibId);
    if (!lib) return;

    showModal(
      'Rename library',
      `<input id="ts-rename-input" type="text" value="${esc(lib.name)}" maxlength="40" />`,
      async () => {
        const name = document.getElementById('ts-rename-input').value.trim();
        if (!name) throw new Error('Name cannot be empty');
        const res = await msg({ action: 'RENAME_LIBRARY', payload: { libraryId: activeLibId, name } });
        if (!res.success) throw new Error(res.error);
        await loadAll();
        showToast('Library renamed');
      },
      () => {
        setTimeout(() => document.getElementById('ts-rename-input')?.focus(), 50);
      }
    );
  }


  function showDeleteLibModal() {
    const lib = libraries.find(l => l.id === activeLibId);
    if (!lib) return;

    showModal(
      'Delete library',
      `Delete "<strong>${esc(lib.name)}</strong>"? All ${lib.videos.length} video${lib.videos.length !== 1 ? 's' : ''} will be removed.`,
      async () => {
        const res = await msg({ action: 'DELETE_LIBRARY', payload: { libraryId: activeLibId } });
        if (!res.success) throw new Error(res.error);
        activeLibId = null;
        await loadAll();
        showToast('Library deleted');
      }
    );
  }

  function showNewLibModal() {
    showModal(
      'New library',
      `<input id="ts-newlib-input" type="text" placeholder="Library name…" maxlength="40" />`,
      async () => {
        const name = document.getElementById('ts-newlib-input').value.trim();
        if (!name) throw new Error('Name cannot be empty');
        const res = await msg({ action: 'CREATE_LIBRARY', payload: { name } });
        if (!res.success) throw new Error(res.error);
        activeLibId = res.library.id;
        await loadAll(true);
        showToast(`"${name}" created`);
      },
      () => {
        setTimeout(() => document.getElementById('ts-newlib-input')?.focus(), 50);
      }
    );
  }


  function showExportModal() {
    const lib = libraries.find(l => l.id === activeLibId);
    if (!lib || lib.videos.length === 0) { showToast('Library is empty', true); return; }

    showModal(
      'Export library',
      `<label style="font-size:12px;color:#909090">Format</label>
       <select id="ts-export-format">
         <option value="txt">Plain text (.txt)</option>
         <option value="json">JSON (.json)</option>
       </select>`,
      async () => {
        const format = document.getElementById('ts-export-format').value;
        const res = await msg({ action: 'EXPORT_LIBRARY', payload: { libraryId: activeLibId, format } });
        if (!res.success) throw new Error(res.error);
        downloadFile(res.content, res.filename, format === 'json' ? 'application/json' : 'text/plain');
        showToast('Export downloaded');
      }
    );
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }


  function showModal(title, bodyHTML, onConfirm, onOpen) {
    document.getElementById('ts-modal-title').textContent = title;
    document.getElementById('ts-modal-body').innerHTML = bodyHTML;
    document.getElementById('ts-modal-backdrop').classList.remove('hidden');

    if (onOpen) onOpen();

    const confirmBtn = document.getElementById('ts-modal-confirm');
    const cancelBtn  = document.getElementById('ts-modal-cancel');

    const newConfirm = confirmBtn.cloneNode(true);
    confirmBtn.replaceWith(newConfirm);
    const newCancel = cancelBtn.cloneNode(true);
    cancelBtn.replaceWith(newCancel);

    newConfirm.addEventListener('click', async () => {
      try {
        await onConfirm();
        closeModal();
      } catch (err) {
        showToast(err.message || 'Error', true);
      }
    });

    newCancel.addEventListener('click', closeModal);
    document.getElementById('ts-modal-backdrop').addEventListener('click', e => {
      if (e.target === document.getElementById('ts-modal-backdrop')) closeModal();
    }, { once: true });
  }

  function closeModal() {
    document.getElementById('ts-modal-backdrop').classList.add('hidden');
  }


  function showToast(message, isError = false) {
    const t = document.getElementById('ts-toast');
    clearTimeout(toastTimer);
    t.textContent = message;
    t.className = isError ? 'error' : '';
    void t.offsetWidth;
    t.classList.add('show');
    toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
  }


  function bindStaticEvents() {
    document.getElementById('ts-add-btn').addEventListener('click', addVideo);
    document.getElementById('ts-url-input').addEventListener('keydown', e => { if (e.key === 'Enter') addVideo(); });
    document.getElementById('ts-new-lib-btn').addEventListener('click', showNewLibModal);
    document.getElementById('ts-rename-btn').addEventListener('click', showRenameModal);
    document.getElementById('ts-delete-lib-btn').addEventListener('click', showDeleteLibModal);
    document.getElementById('ts-export-btn').addEventListener('click', showExportModal);
  }


  function msg(payload) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(payload, res => {
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        resolve(res);
      });
    });
  }

  function esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }


  document.addEventListener('DOMContentLoaded', init);

})();