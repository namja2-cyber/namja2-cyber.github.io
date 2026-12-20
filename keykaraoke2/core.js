(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.Karaoke2Core = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const KEY_LABELS = {
    original: '원곡 키',
    male: '남자키',
    female: '여자키',
  };
  const KEY_SUFFIXES = {
    original: '노래방 MR 원곡 원키',
    male: '노래방 MR 남자키',
    female: '노래방 MR 여자키',
  };
  const RECENT_LIMIT = 20;
  const RESULTS_LIMIT = 5;
  const RECENT_STORAGE_KEY = 'keykaraoke2:recent:v1';
  const API_KEY_STORAGE_KEY = 'keykaraoke2:apiKey:v1';
  const YOUTUBE_API_ENDPOINT = 'https://www.googleapis.com/youtube/v3/search';

  function isKind(kind) {
    return Object.prototype.hasOwnProperty.call(KEY_LABELS, kind);
  }

  function buildSearchTerms(kind, query) {
    if (!isKind(kind)) throw new TypeError(`Unknown key kind: ${kind}`);
    const cleaned = String(query == null ? '' : query).trim();
    return `${cleaned} ${KEY_SUFFIXES[kind]}`.trim();
  }

  function buildYouTubeSearchUrl(kind, query) {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(buildSearchTerms(kind, query))}`;
  }

  function encodeParam(value) {
    return encodeURIComponent(String(value)).replace(/%20/g, '+');
  }

  function buildApiRequestUrl(kind, query, apiKey) {
    const params = [
      ['part', 'snippet'],
      ['type', 'video'],
      ['maxResults', String(RESULTS_LIMIT)],
      ['videoEmbeddable', 'true'],
      ['q', buildSearchTerms(kind, query)],
      ['key', String(apiKey == null ? '' : apiKey).trim()],
    ].map(([name, value]) => `${name}=${encodeParam(value)}`).join('&');
    return `${YOUTUBE_API_ENDPOINT}?${params}`;
  }

  function watchUrl(videoId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(String(videoId == null ? '' : videoId))}`;
  }

  function parseSearchResults(data) {
    const items = data && Array.isArray(data.items) ? data.items : [];
    const results = [];
    for (const item of items) {
      if (results.length >= RESULTS_LIMIT) break;
      const videoId = item && item.id && typeof item.id.videoId === 'string' ? item.id.videoId : '';
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) continue;
      const snippet = item.snippet || {};
      const thumbnails = snippet.thumbnails || {};
      const thumb = thumbnails.medium || thumbnails.high || thumbnails.default || null;
      results.push({
        videoId,
        title: typeof snippet.title === 'string' && snippet.title.trim() ? snippet.title.trim() : '제목 없는 영상',
        channel: typeof snippet.channelTitle === 'string' ? snippet.channelTitle.trim() : '',
        thumbnail: thumb && typeof thumb.url === 'string' ? thumb.url : '',
      });
    }
    return results;
  }

  function classifyApiError(status, data) {
    const error = data && data.error;
    const list = error && Array.isArray(error.errors) ? error.errors : [];
    const details = error && Array.isArray(error.details) ? error.details : [];
    const reasons = [];
    for (const entry of list) if (entry && typeof entry.reason === 'string') reasons.push(entry.reason);
    for (const entry of details) if (entry && typeof entry.reason === 'string') reasons.push(entry.reason);
    const message = error && typeof error.message === 'string' ? error.message : '';
    if (reasons.some((r) => /quota|limit/i.test(r)) || /quota|dailyLimit/i.test(message)) return 'quota';
    const invalidReason = reasons.some((r) =>
      r === 'keyInvalid' || r === 'API_KEY_INVALID' || (/key/i.test(r) && /invalid|blocked|restricted/i.test(r)));
    if (invalidReason || /API key not valid|API_KEY_INVALID|keyInvalid/i.test(message) || status === 400 || status === 403) {
      return 'invalidKey';
    }
    return 'other';
  }

  function recentIdentity(entry) {
    return `${String(entry.query).trim().toLowerCase()}\u0000${entry.kind}`;
  }

  function isRecentRecord(record) {
    return Boolean(
      record && typeof record.query === 'string' && record.query.trim() && isKind(record.kind),
    );
  }

  function readRecent(storage) {
    try {
      const entries = JSON.parse(storage.getItem(RECENT_STORAGE_KEY) || '[]');
      if (!Array.isArray(entries)) return [];
      const cleaned = [];
      const seen = new Set();
      for (const entry of entries) {
        if (!isRecentRecord(entry)) continue;
        const record = { query: entry.query.trim(), kind: entry.kind, savedAt: Number(entry.savedAt) || 0 };
        const identity = recentIdentity(record);
        if (seen.has(identity)) continue;
        seen.add(identity);
        cleaned.push(record);
        if (cleaned.length >= RECENT_LIMIT) break;
      }
      return cleaned;
    } catch (_) {
      return [];
    }
  }

  function saveRecent(storage, entry) {
    const record = {
      query: String(entry && entry.query != null ? entry.query : '').trim(),
      kind: entry && entry.kind,
      savedAt: Date.now(),
    };
    if (!isRecentRecord(record)) throw new TypeError('Invalid recent record');
    const identity = recentIdentity(record);
    const updated = [record, ...readRecent(storage).filter((item) => recentIdentity(item) !== identity)]
      .slice(0, RECENT_LIMIT);
    storage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  function clearRecent(storage) {
    storage.removeItem(RECENT_STORAGE_KEY);
  }

  function readApiKey(storage) {
    try {
      return String(storage.getItem(API_KEY_STORAGE_KEY) || '').trim();
    } catch (_) {
      return '';
    }
  }

  function saveApiKey(storage, value) {
    const cleaned = String(value == null ? '' : value).trim();
    if (!cleaned) throw new TypeError('API key is empty');
    storage.setItem(API_KEY_STORAGE_KEY, cleaned);
    return cleaned;
  }

  function clearApiKey(storage) {
    storage.removeItem(API_KEY_STORAGE_KEY);
  }

  return {
    KEY_LABELS,
    KEY_SUFFIXES,
    RECENT_LIMIT,
    RESULTS_LIMIT,
    RECENT_STORAGE_KEY,
    API_KEY_STORAGE_KEY,
    isKind,
    buildSearchTerms,
    buildYouTubeSearchUrl,
    buildApiRequestUrl,
    watchUrl,
    parseSearchResults,
    classifyApiError,
    readRecent,
    saveRecent,
    clearRecent,
    readApiKey,
    saveApiKey,
    clearApiKey,
  };
});
