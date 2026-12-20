(() => {
  const { buildSearchUrl, readRecentSearches, saveRecentSearch, clearRecentSearches } = window.KaraokeCore;
  const queryInput = document.getElementById('songQuery');
  const searchForm = document.getElementById('songSearch');
  const toast = document.getElementById('toast');
  const recentPanel = document.getElementById('recentPanel');
  const recentCount = document.getElementById('recentCount');
  const recentList = document.getElementById('recentList');
  const clearRecentButton = document.getElementById('clearRecent');
  const keySection = document.querySelector('.key-section');
  const searchLinks = {
    original: document.getElementById('searchOriginal'),
    male: document.getElementById('searchMale'),
    female: document.getElementById('searchFemale'),
  };
  const labels = { original: '원곡 키', male: '남자키', female: '여자키' };
  let toastTimer = null;

  function updateSearches(query) {
    const cleaned = query.trim();
    Object.entries(searchLinks).forEach(([kind, link]) => {
      link.href = buildSearchUrl(kind, cleaned);
    });
  }

  function renderRecentSearches() {
    let entries = [];
    try {
      entries = readRecentSearches(window.localStorage);
    } catch (_) {
      entries = [];
    }
    recentList.replaceChildren();
    recentPanel.hidden = entries.length === 0;
    recentCount.textContent = entries.length ? `${entries.length}` : '';
    entries.forEach((entry) => {
      const link = document.createElement('a');
      link.className = 'recent-item';
      link.href = buildSearchUrl(entry.kind, entry.query);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `${entry.query}, ${labels[entry.kind]} YouTube 검색 다시 열기`);
      const queryLabel = document.createElement('strong');
      queryLabel.textContent = entry.query;
      const detail = document.createElement('span');
      const keyLabel = labels[entry.kind];
      detail.textContent = entry.searchMode === 'artist' ? `가수 · ${keyLabel}` : entry.searchMode === 'song' ? `곡 · ${keyLabel}` : keyLabel;
      link.append(queryLabel, detail);
      recentList.append(link);
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = queryInput.value.trim();
    if (!query) {
      updateSearches('');
      queryInput.focus();
      return;
    }
    updateSearches(query);
    keySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  queryInput.addEventListener('input', () => updateSearches(queryInput.value));

  Object.entries(searchLinks).forEach(([kind, link]) => {
    link.addEventListener('click', (event) => {
      const query = queryInput.value.trim();
      if (!query) {
        event.preventDefault();
        updateSearches('');
        queryInput.focus();
        showToast('먼저 곡 제목이나 가수를 입력해 주세요.');
        return;
      }
      link.href = buildSearchUrl(kind, query);
      try {
        saveRecentSearch(window.localStorage, { query, searchMode: 'all', kind });
        renderRecentSearches();
      } catch (_) {
        showToast('브라우저에서 최근 곡을 저장할 수 없어요.');
      }
    });
  });

  clearRecentButton.addEventListener('click', () => {
    try {
      clearRecentSearches(window.localStorage);
      renderRecentSearches();
      showToast('최근 곡 기록을 지웠어요.');
    } catch (_) {
      showToast('기록을 지우지 못했어요.');
    }
  });

  updateSearches('');
  renderRecentSearches();
})();
