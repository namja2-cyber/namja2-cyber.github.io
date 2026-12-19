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
  const recentStorageKey = 'keykaraoke:recent:v1';
  const recentLimit = 10;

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

  function isRecentRecord(record) {
    return Boolean(
      record && typeof record.query === 'string' && record.query.trim() &&
      ['song', 'artist'].includes(record.searchMode) &&
      Object.prototype.hasOwnProperty.call(suffixes, record.kind),
    );
  }

  function readRecentSearches(storage) {
    try {
      const entries = JSON.parse(storage.getItem(recentStorageKey) || '[]');
      return Array.isArray(entries) ? entries.filter(isRecentRecord).slice(0, recentLimit) : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecentSearch(storage, entry) {
    const query = String(entry?.query ?? '').trim();
    const record = {
      query,
      searchMode: entry?.searchMode,
      kind: entry?.kind,
      savedAt: Date.now(),
    };
    if (!isRecentRecord(record)) throw new TypeError('Invalid recent search record');
    const identity = (item) => `${item.query.toLocaleLowerCase()}\u0000${item.searchMode}\u0000${item.kind}`;
    const updated = [record, ...readRecentSearches(storage).filter((item) => identity(item) !== identity(record))]
      .slice(0, recentLimit);
    storage.setItem(recentStorageKey, JSON.stringify(updated));
    return updated;
  }

  function clearRecentSearches(storage) {
    storage.removeItem(recentStorageKey);
  }

  return { buildSearchUrl, parseVideoId, readRecentSearches, saveRecentSearch, clearRecentSearches };
});
