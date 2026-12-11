// Runs right after renderer/js/bridge.js: sample games' art (app://art/steam-<id>/<file>)
// comes straight from Steam's public image server; other app:// files have no source here.
(() => {
  window.appUrl = (url) => {
    if (typeof url !== 'string' || !url.startsWith('app://')) return url;
    const m = /^app:\/\/art\/steam-(\d+)\/([^?]+)/.exec(url);
    if (m) return `https://cdn.cloudflare.steamstatic.com/steam/apps/${m[1]}/${decodeURIComponent(m[2])}`;
    // Apps installed from Wolf Store in the preview: their icon and picture.
    const lin = /^app:\/\/art\/(lin-[^/]+)\/([a-z]+)/.exec(url);
    if (lin && window.__previewArt && window.__previewArt[lin[1]]) return window.__previewArt[lin[1]][lin[2]] || 'data:,';
    // Profile pictures: from the avatars folder, or uploaded in this browser.
    const lib = /^app:\/\/avatar\/lib\/([^?]+)/.exec(url);
    if (lib) return `/__avatars/${lib[1]}`;
    const up = /^app:\/\/avatar\/up-(\w+)/.exec(url);
    if (up) return localStorage.getItem(`wolfPreviewAvatar.${up[1]}`) || 'data:,';
    return 'data:,';
  };
})();
