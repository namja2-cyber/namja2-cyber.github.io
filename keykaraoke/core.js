(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.KaraokeCore = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const suffixes = {
    original: '노래방 MR 원곡 원키',
    male: '노래방 MR 남자키',
    female: '노래방 MR 여자키',
  };

  function buildSearchUrl(kind, query) {
    if (!Object.prototype.hasOwnProperty.call(suffixes, kind)) {
      throw new TypeError(`Unknown key version: ${kind}`);
    }
    const terms = `${String(query).trim()} ${suffixes[kind]}`.trim();
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(terms)}`;
  }

  function parseVideoId(value) {
    const raw = String(value).trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const url = new URL(raw);
      const host = url.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') {
        const id = url.pathname.split('/').filter(Boolean)[0];
        return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
        const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1];
        return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  return { buildSearchUrl, parseVideoId };
});
