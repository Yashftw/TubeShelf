chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get("libraries");
  if (!data.libraries || data.libraries.length === 0) {
    await chrome.storage.local.set({
      libraries: [{
        id: "lib_default",
        name: "Watch Later",
        createdAt: Date.now(),
        videos: []
      }]
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message).then(sendResponse).catch(err => {
    sendResponse({ success: false, error: err.message });
  });
  return true;
});

async function handleMessage({ action, payload }) {
  const store = await chrome.storage.local.get("libraries");
  const libraries = store.libraries || [];

  switch (action) {

    case "GET_LIBRARIES":
      return { success: true, libraries };

    case "CREATE_LIBRARY": {
      const lib = { id: "lib_" + Date.now(), name: payload.name.trim(), createdAt: Date.now(), videos: [] };
      libraries.push(lib);
      await chrome.storage.local.set({ libraries });
      return { success: true, library: lib };
    }

    case "RENAME_LIBRARY": {
      const lib = libraries.find(l => l.id === payload.libraryId);
      if (!lib) throw new Error("Library not found");
      lib.name = payload.name.trim();
      await chrome.storage.local.set({ libraries });
      return { success: true };
    }

    case "DELETE_LIBRARY": {
      if (libraries.length <= 1) throw new Error("Cannot delete your last library");
      const filtered = libraries.filter(l => l.id !== payload.libraryId);
      await chrome.storage.local.set({ libraries: filtered });
      return { success: true };
    }

    case "ADD_VIDEO": {
      const videoId = extractVideoId(payload.url);
      if (!videoId) throw new Error("Invalid YouTube URL");
      const lib = libraries.find(l => l.id === payload.libraryId);
      if (!lib) throw new Error("Library not found");
      if (lib.videos.some(v => v.videoId === videoId)) throw new Error("Already saved in this library");
      const video = {
        id: "vid_" + Date.now(),
        url: `https://www.youtube.com/watch?v=${videoId}`,
        videoId,
        title: payload.title?.trim() || "Untitled Video",
        thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        savedAt: Date.now()
      };
      lib.videos.unshift(video);
      await chrome.storage.local.set({ libraries });
      return { success: true, video };
    }

    case "DELETE_VIDEO": {
      const lib = libraries.find(l => l.id === payload.libraryId);
      if (!lib) throw new Error("Library not found");
      lib.videos = lib.videos.filter(v => v.id !== payload.videoId);
      await chrome.storage.local.set({ libraries });
      return { success: true };
    }

    case "MOVE_VIDEO": {
      const from = libraries.find(l => l.id === payload.fromLibraryId);
      const to   = libraries.find(l => l.id === payload.toLibraryId);
      if (!from || !to) throw new Error("Library not found");
      const idx = from.videos.findIndex(v => v.id === payload.videoId);
      if (idx === -1) throw new Error("Video not found");
      const [video] = from.videos.splice(idx, 1);
      if (to.videos.some(v => v.videoId === video.videoId)) throw new Error("Already in destination library");
      to.videos.unshift(video);
      await chrome.storage.local.set({ libraries });
      return { success: true };
    }

    case "CHECK_VIDEO_SAVED": {
      const savedIn = libraries
        .filter(l => l.videos.some(v => v.videoId === payload.videoId))
        .map(l => l.id);
      return { success: true, savedIn };
    }

    case "EXPORT_LIBRARY": {
      const lib = libraries.find(l => l.id === payload.libraryId);
      if (!lib) throw new Error("Library not found");
      let content, filename;
      if (payload.format === "json") {
        content = JSON.stringify({ library: lib.name, videos: lib.videos.map(v => ({ title: v.title, url: v.url })) }, null, 2);
        filename = `tubeshelf-${lib.name.toLowerCase().replace(/\s+/g, "-")}.json`;
      } else {
        content = `${lib.name}\n\n` + lib.videos.map((v, i) => `${i + 1}. ${v.title}\n   ${v.url}`).join("\n\n");
        filename = `tubeshelf-${lib.name.toLowerCase().replace(/\s+/g, "-")}.txt`;
      }
      return { success: true, content, filename };
    }

    default:
      throw new Error("Unknown action: " + action);
  }
}

function extractVideoId(url) {
  try {
    const u = new URL(url);
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    if (u.hostname === "youtu.be") return u.pathname.slice(1);
    return null;
  } catch { return null; }
}