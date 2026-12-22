/**
 * app.js — 서재문고 온라인 도서 스토어 메인 애플리케이션 (Pure Vanilla JS)
 */

import {
  fetchBooks,
  fetchBanners,
  fetchReviewsMap,
  calcSalePrice,
  formatWon,
  escapeHtml,
  storage,
} from './api.js';

const STORAGE_KEYS = {
  cart: 'seojae_cart_v1',
  wishlist: 'seojae_wishlist_v1',
  recent: 'seojae_recent_v1',
  reviews: 'seojae_user_reviews_v1',
  orders: 'seojae_orders_v1',
  coupon: 'seojae_coupon_v1',
};

const FREE_SHIPPING_THRESHOLD = 15000;
const SHIPPING_FEE = 3000;
const COUPON_DISCOUNT = 3000;

/* ==========================================================================
   애플리케이션 상태 (State)
   ========================================================================== */
const state = {
  books: [],
  banners: [],
  fetchedReviews: {},
  userReviews: storage.get(STORAGE_KEYS.reviews, {}),
  cart: storage.get(STORAGE_KEYS.cart, []),
  wishlist: storage.get(STORAGE_KEYS.wishlist, []),
  recentIds: storage.get(STORAGE_KEYS.recent, []),
  orders: storage.get(STORAGE_KEYS.orders, []),
  couponClaimed: storage.get(STORAGE_KEYS.coupon, false),
  useCouponInCart: false,

  // UI 필터 및 캐러셀 상태
  bannerIndex: 0,
  bannerPaused: false,
  bannerTimer: null,

  todayCategory: 'all',
  todaySelectedId: null,

  catalogFilter: 'all',
  sortBy: 'rank',
  searchQuery: '',
  searchScope: 'all',

  activeDetailBookId: null,
  detailQty: 1,
};

/* ==========================================================================
   DOM 참조 캐시
   ========================================================================== */
const el = {
  // Header & Search
  searchForm: document.getElementById('searchForm'),
  searchScope: document.getElementById('searchScope'),
  searchInput: document.getElementById('searchInput'),
  searchClearBtn: document.getElementById('searchClearBtn'),
  searchSuggest: document.getElementById('searchSuggest'),
  headerCartCount: document.getElementById('headerCartCount'),
  utilWishlistCount: document.getElementById('utilWishlistCount'),
  categoryMenuBtn: document.getElementById('categoryMenuBtn'),
  categoryMegaPanel: document.getElementById('categoryMegaPanel'),

  // Hero
  heroSlides: document.getElementById('heroSlides'),
  heroCounter: document.getElementById('heroCounter'),
  heroPauseBtn: document.getElementById('heroPauseBtn'),
  heroPauseIcon: document.getElementById('heroPauseIcon'),
  heroPrevBtn: document.getElementById('heroPrevBtn'),
  heroNextBtn: document.getElementById('heroNextBtn'),
  heroAllEventsBtn: document.getElementById('heroAllEventsBtn'),
  heroSpotlightCard: document.getElementById('heroSpotlightCard'),
  claimCouponBtn: document.getElementById('claimCouponBtn'),
  missionTitle: document.getElementById('missionTitle'),
  missionStatus: document.getElementById('missionStatus'),

  // Today Pick
  todayTabs: document.getElementById('todayTabs'),
  todayShowcase: document.getElementById('todayShowcase'),
  todayMoreBtn: document.getElementById('todayMoreBtn'),

  // Catalog
  catalogFilterTabs: document.getElementById('catalogFilterTabs'),
  catalogResultCount: document.getElementById('catalogResultCount'),
  sortSelect: document.getElementById('sortSelect'),
  activeQueryBar: document.getElementById('activeQueryBar'),
  activeQueryText: document.getElementById('activeQueryText'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  bookGrid: document.getElementById('bookGrid'),

  // Recent Floating
  recentToggleBtn: document.getElementById('recentToggleBtn'),
  recentCountBadge: document.getElementById('recentCountBadge'),
  recentPopover: document.getElementById('recentPopover'),
  recentList: document.getElementById('recentList'),
  clearRecentBtn: document.getElementById('clearRecentBtn'),

  // Modals & Drawers
  bookDetailModal: document.getElementById('bookDetailModal'),
  detailBookTitle: document.getElementById('detailBookTitle'),
  bookDetailBody: document.getElementById('bookDetailBody'),

  cartDrawer: document.getElementById('cartDrawer'),
  drawerCartCount: document.getElementById('drawerCartCount'),
  cartDrawerBody: document.getElementById('cartDrawerBody'),
  cartDrawerFooter: document.getElementById('cartDrawerFooter'),

  checkoutModal: document.getElementById('checkoutModal'),
  checkoutModalBody: document.getElementById('checkoutModalBody'),

  infoModal: document.getElementById('infoModal'),
  infoModalTitle: document.getElementById('infoModalTitle'),
  infoModalBody: document.getElementById('infoModalBody'),

  toastRegion: document.getElementById('toastRegion'),
};

/* ==========================================================================
   초기화 (Bootstrap + Fetch API)
   ========================================================================== */
async function init() {
  bindStaticEvents();
  renderCouponCardState();
  updateBadges();
  renderCatalogSkeleton();

  try {
    // Fetch API로 3개의 JSON 엔드포인트를 병렬 로드
    const [books, banners, reviews] = await Promise.all([
      fetchBooks(),
      fetchBanners(),
      fetchReviewsMap(),
    ]);

    state.books = books;
    state.banners = banners;
    state.fetchedReviews = reviews;

    const firstToday = books.find((b) => b.isTodayPick) || books[0];
    state.todaySelectedId = firstToday ? firstToday.id : null;

    renderHeroSlide();
    startBannerAutoplay();
    renderTodaySection();
    renderCatalog();
    renderRecentPopover();
  } catch (error) {
    console.error('데이터 로딩 오류:', error);
    renderFetchError(error.message);
  }
}

/* ==========================================================================
   토스트 알림
   ========================================================================== */
function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;
  el.toastRegion.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 2400);
}

/* ==========================================================================
   히어로 배너 캐러셀 렌더링 & 제어
   ========================================================================== */
function getBannerArtSvg(artType) {
  if (artType === 'trophy') {
    return `
      <svg viewBox="0 0 220 190" width="210" height="180" aria-hidden="true">
        <defs>
          <linearGradient id="trophyGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#86efac"/>
            <stop offset="50%" stop-color="#60a5fa"/>
            <stop offset="100%" stop-color="#a78bfa"/>
          </linearGradient>
        </defs>
        <circle cx="110" cy="86" r="76" fill="url(#trophyGrad)" opacity="0.16"/>
        <path d="M68 42 H152 V84 C152 110 134 128 110 128 C86 128 68 110 68 84 Z" fill="url(#trophyGrad)"/>
        <path d="M68 54 H48 C48 84 58 98 74 100" fill="none" stroke="url(#trophyGrad)" stroke-width="9" stroke-linecap="round"/>
        <path d="M152 54 H172 C172 84 162 98 146 100" fill="none" stroke="url(#trophyGrad)" stroke-width="9" stroke-linecap="round"/>
        <rect x="98" y="124" width="24" height="24" fill="url(#trophyGrad)"/>
        <rect x="76" y="146" width="68" height="14" rx="7" fill="#e0f2fe"/>
        <polygon points="110,60 116,74 131,75 119,85 123,100 110,92 97,100 101,85 89,75 104,74" fill="#ffffff" opacity="0.9"/>
        <circle cx="44" cy="36" r="4" fill="#fde047"/>
        <circle cx="182" cy="44" r="3.5" fill="#f472b6"/>
        <circle cx="176" cy="126" r="4.5" fill="#86efac"/>
        <circle cx="38" cy="118" r="3" fill="#93c5fd"/>
      </svg>
    `;
  }
  if (artType === 'books') {
    return `
      <svg viewBox="0 0 220 190" width="210" height="180" aria-hidden="true">
        <rect x="34" y="54" width="54" height="106" rx="6" fill="#d1fae5" transform="rotate(-8 61 107)"/>
        <rect x="86" y="38" width="56" height="122" rx="6" fill="#34d399"/>
        <rect x="142" y="52" width="50" height="108" rx="6" fill="#fef3c7" transform="rotate(6 167 106)"/>
        <line x1="98" y1="64" x2="130" y2="64" stroke="#065f46" stroke-width="4" stroke-linecap="round"/>
        <line x1="98" y1="80" x2="124" y2="80" stroke="#065f46" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (artType === 'code') {
    return `
      <svg viewBox="0 0 220 190" width="210" height="180" aria-hidden="true">
        <rect x="24" y="34" width="172" height="122" rx="12" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <circle cx="42" cy="52" r="4.5" fill="#f87171"/>
        <circle cx="58" cy="52" r="4.5" fill="#fbbf24"/>
        <circle cx="74" cy="52" r="4.5" fill="#34d399"/>
        <text x="42" y="88" font-family="monospace" font-size="14" fill="#38bdf8">fetch('./data/books.json')</text>
        <text x="42" y="112" font-family="monospace" font-size="14" fill="#a7f3d0">  .then(res =&gt; res.json())</text>
        <text x="42" y="136" font-family="monospace" font-size="14" fill="#e2e8f0">  .then(renderCatalog);</text>
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 220 190" width="210" height="180" aria-hidden="true">
      <rect x="34" y="114" width="26" height="44" rx="4" fill="#c084fc" opacity="0.5"/>
      <rect x="74" y="92" width="26" height="66" rx="4" fill="#c084fc" opacity="0.72"/>
      <rect x="114" y="68" width="26" height="90" rx="4" fill="#e879f9" opacity="0.88"/>
      <rect x="154" y="42" width="26" height="116" rx="4" fill="#fde047"/>
      <path d="M46 102 L86 80 L126 56 L166 28" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="166" cy="28" r="6" fill="#fde047"/>
    </svg>
  `;
}

function renderHeroSlide() {
  if (!state.banners.length) return;
  const banner = state.banners[state.bannerIndex];

  el.heroSlides.innerHTML = `
    <div class="hero-slide" data-theme="${escapeHtml(banner.theme)}">
      <div class="hero-copy">
        <span class="hero-kicker">${escapeHtml(banner.kicker)}</span>
        <h1 class="hero-title">${escapeHtml(banner.title)}</h1>
        <p class="hero-subtitle">${escapeHtml(banner.subtitle)}</p>
        <button type="button" class="hero-cta-btn" id="heroSlideCta">
          ${escapeHtml(banner.ctaText)} &rarr;
        </button>
      </div>
      <div class="hero-art-panel">
        ${getBannerArtSvg(banner.artType)}
        <div class="hero-art-label">${escapeHtml(banner.accentLabel)}</div>
      </div>
    </div>
  `;

  el.heroCounter.textContent = `${state.bannerIndex + 1} / ${state.banners.length}`;

  const cta = document.getElementById('heroSlideCta');
  if (cta) {
    cta.addEventListener('click', () => handleBannerAction(banner));
  }
}

function handleBannerAction(banner) {
  if (banner.actionType === 'book') {
    openBookDetail(banner.actionValue);
  } else if (banner.actionType === 'category') {
    applyCatalogFilter(banner.actionValue, true);
  }
}

function stepBanner(delta) {
  if (!state.banners.length) return;
  state.bannerIndex = (state.bannerIndex + delta + state.banners.length) % state.banners.length;
  renderHeroSlide();
}

function startBannerAutoplay() {
  stopBannerAutoplay();
  if (state.bannerPaused) return;
  state.bannerTimer = window.setInterval(() => stepBanner(1), 5200);
}

function stopBannerAutoplay() {
  if (state.bannerTimer) {
    window.clearInterval(state.bannerTimer);
    state.bannerTimer = null;
  }
}

/* ==========================================================================
   오늘의 선택 (Today's Pick) 렌더링
   ========================================================================== */
function renderTodaySection() {
  const pool =
    state.todayCategory === 'all'
      ? state.books.filter((b) => b.isTodayPick)
      : state.books.filter((b) => b.category === state.todayCategory);

  const displayList = pool.length ? pool.slice(0, 4) : state.books.slice(0, 4);
  const selected =
    displayList.find((b) => b.id === state.todaySelectedId) || displayList[0];

  if (!selected) return;
  state.todaySelectedId = selected.id;

  const salePrice = calcSalePrice(selected.price, selected.discountRate);

  el.todayShowcase.innerHTML = `
    <div class="today-featured">
      <button type="button" class="today-cover-btn" data-open-book="${escapeHtml(selected.id)}" aria-label="${escapeHtml(selected.title)} 상세보기">
        <img src="${escapeHtml(selected.cover)}" alt="${escapeHtml(selected.title)} 표지" referrerpolicy="no-referrer" />
      </button>
      <div class="today-info">
        <div class="today-meta-line">
          <span>${escapeHtml(selected.category)}</span> ·
          <span>${escapeHtml(selected.subCategory)}</span> ·
          <span>${escapeHtml(selected.publisher)}</span>
        </div>
        <h3 class="today-book-title">
          <button type="button" data-open-book="${escapeHtml(selected.id)}">${escapeHtml(selected.title)}</button>
        </h3>
        <div class="today-meta-line">${escapeHtml(selected.author)} 지음 · ${escapeHtml(selected.pubDate)}</div>
        <p class="today-md-comment">${escapeHtml(selected.mdComment)}</p>
        <div class="today-price-row tabular-nums">
          <span class="price-discount">${selected.discountRate}%</span>
          <span class="price-sale">${formatWon(salePrice)}</span>
          <span class="price-origin">${formatWon(selected.price)}</span>
        </div>
        <div class="today-actions">
          <button type="button" class="btn-green" data-add-cart="${escapeHtml(selected.id)}">장바구니 담기</button>
          <button type="button" class="btn-outline" data-open-book="${escapeHtml(selected.id)}">상세보기</button>
        </div>
      </div>
    </div>

    <div class="today-thumbs" role="listbox" aria-label="오늘의 선택 도서 목록">
      ${displayList
        .map(
          (book) => `
          <button
            type="button"
            class="today-thumb-btn ${book.id === selected.id ? 'is-selected' : ''}"
            data-select-today="${escapeHtml(book.id)}"
            aria-selected="${book.id === selected.id ? 'true' : 'false'}"
          >
            <img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)} 표지" referrerpolicy="no-referrer" />
            <span class="today-thumb-title">${escapeHtml(book.title)}</span>
          </button>
        `
        )
        .join('')}
    </div>
  `;
}

/* ==========================================================================
   도서 카탈로그 필터 · 정렬 · 렌더링
   ========================================================================== */
function getFilteredBooks() {
  let list = [...state.books];

  // 카테고리 / 베스트 / 신간 필터
  if (state.catalogFilter === 'best') {
    list = list.filter((b) => b.isBest);
  } else if (state.catalogFilter === 'new') {
    list = list.filter((b) => b.isNew);
  } else if (state.catalogFilter !== 'all') {
    list = list.filter((b) => b.category === state.catalogFilter);
  }

  // 검색어 필터
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    list = list.filter((b) => {
      if (state.searchScope === 'title') {
        return b.title.toLowerCase().includes(q) || b.subtitle.toLowerCase().includes(q);
      }
      if (state.searchScope === 'author') {
        return b.author.toLowerCase().includes(q);
      }
      if (state.searchScope === 'publisher') {
        return b.publisher.toLowerCase().includes(q);
      }
      return (
        b.title.toLowerCase().includes(q) ||
        b.subtitle.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.publisher.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.subCategory.toLowerCase().includes(q)
      );
    });
  }

  // 정렬
  switch (state.sortBy) {
    case 'newest':
      list.sort((a, b) => b.pubDate.localeCompare(a.pubDate));
      break;
    case 'rating':
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case 'priceAsc':
      list.sort((a, b) => calcSalePrice(a.price, a.discountRate) - calcSalePrice(b.price, b.discountRate));
      break;
    case 'priceDesc':
      list.sort((a, b) => calcSalePrice(b.price, b.discountRate) - calcSalePrice(a.price, a.discountRate));
      break;
    case 'rank':
    default:
      list.sort((a, b) => a.rank - b.rank);
      break;
  }

  return list;
}

function renderCatalogSkeleton() {
  el.bookGrid.innerHTML = Array.from({ length: 8 })
    .map(() => '<div class="skeleton-card" aria-hidden="true"></div>')
    .join('');
}

function renderFetchError(message) {
  el.bookGrid.innerHTML = `
    <div class="grid-state-box">
      <h3>도서 데이터를 불러오지 못했습니다</h3>
      <p>${escapeHtml(message)}</p>
      <button type="button" class="btn-primary" id="retryFetchBtn">다시 시도</button>
    </div>
  `;
  const retryBtn = document.getElementById('retryFetchBtn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => init());
  }
}

function renderCatalog() {
  const books = getFilteredBooks();
  el.catalogResultCount.textContent = `총 ${books.length}권`;

  // 활성 필터/검색 안내 바 표시
  const hasFilter = state.catalogFilter !== 'all' || state.searchQuery.trim() !== '';
  if (hasFilter) {
    const parts = [];
    if (state.catalogFilter !== 'all') {
      const labelMap = { best: '베스트셀러', new: '화제의 신간' };
      parts.push(`분류: ${labelMap[state.catalogFilter] || state.catalogFilter}`);
    }
    if (state.searchQuery.trim()) {
      parts.push(`검색어: "${state.searchQuery.trim()}"`);
    }
    el.activeQueryText.textContent = `${parts.join(' · ')} (${books.length}건)`;
    el.activeQueryBar.hidden = false;
  } else {
    el.activeQueryBar.hidden = true;
  }

  if (!books.length) {
    el.bookGrid.innerHTML = `
      <div class="grid-state-box">
        <h3>조건에 맞는 도서가 없습니다</h3>
        <p>검색어를 바꾸거나 필터를 초기화해 전체 도서를 확인해 보세요.</p>
        <button type="button" class="btn-primary" id="emptyResetBtn">전체 도서 보기</button>
      </div>
    `;
    const btn = document.getElementById('emptyResetBtn');
    if (btn) btn.addEventListener('click', resetAllFilters);
    return;
  }

  el.bookGrid.innerHTML = books
    .map((book) => {
      const salePrice = calcSalePrice(book.price, book.discountRate);
      const isWished = state.wishlist.includes(book.id);

      return `
        <article class="book-card">
          <div class="book-cover-stage" data-open-book="${escapeHtml(book.id)}">
            <span class="book-rank-label tabular-nums">${String(book.rank).padStart(2, '0')}</span>
            <button
              type="button"
              class="book-wish-btn ${isWished ? 'is-wished' : ''}"
              data-toggle-wish="${escapeHtml(book.id)}"
              aria-label="${escapeHtml(book.title)} ${isWished ? '찜 해제' : '찜하기'}"
              aria-pressed="${isWished ? 'true' : 'false'}"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="${isWished ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z"/>
              </svg>
            </button>
            <img
              class="book-cover-img"
              src="${escapeHtml(book.cover)}"
              alt="${escapeHtml(book.title)} 표지"
              loading="lazy"
              referrerpolicy="no-referrer"
            />
          </div>

          <div class="book-info">
            <div class="book-meta-top">${escapeHtml(book.category)} · ${escapeHtml(book.badge)}</div>
            <h3 class="book-title">
              <button type="button" data-open-book="${escapeHtml(book.id)}">${escapeHtml(book.title)}</button>
            </h3>
            <p class="book-author">${escapeHtml(book.author)} · ${escapeHtml(book.publisher)}</p>
            <div class="book-rating-row tabular-nums">
              <span class="star-accent">★ ${book.rating.toFixed(1)}</span>
              <span>리뷰 ${getBookReviews(book.id).length + book.reviewCount}</span>
            </div>
            <div class="book-card-foot">
              <div class="book-price-group tabular-nums">
                <span class="price-discount">${book.discountRate}%</span>
                <span class="price-sale">${formatWon(salePrice)}</span>
              </div>
              <button type="button" class="quick-cart-btn" data-add-cart="${escapeHtml(book.id)}">담기</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function applyCatalogFilter(filterValue, shouldScroll = false) {
  state.catalogFilter = filterValue;
  syncFilterButtons();
  renderCatalog();

  if (shouldScroll) {
    document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
  }
}

function syncFilterButtons() {
  document.querySelectorAll('#catalogFilterTabs .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.cat === state.catalogFilter);
  });

  document.querySelectorAll('.utility-brands .brand-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.channel === state.catalogFilter);
  });
}

function resetAllFilters() {
  state.catalogFilter = 'all';
  state.searchQuery = '';
  state.searchScope = 'all';
  state.sortBy = 'rank';
  el.searchInput.value = '';
  el.searchScope.value = 'all';
  el.sortSelect.value = 'rank';
  el.searchClearBtn.hidden = true;
  el.searchSuggest.hidden = true;
  syncFilterButtons();
  renderCatalog();
}

/* ==========================================================================
   검색 자동완성
   ========================================================================== */
function renderSearchSuggestions() {
  const q = el.searchInput.value.trim().toLowerCase();
  el.searchClearBtn.hidden = q.length === 0;

  if (!q) {
    el.searchSuggest.hidden = true;
    return;
  }

  const matches = state.books
    .filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.publisher.toLowerCase().includes(q)
    )
    .slice(0, 5);

  if (!matches.length) {
    el.searchSuggest.hidden = true;
    return;
  }

  el.searchSuggest.innerHTML = matches
    .map(
      (book) => `
      <button type="button" class="suggest-item" data-suggest-book="${escapeHtml(book.id)}">
        <span class="suggest-title">${escapeHtml(book.title)}</span>
        <span class="suggest-meta">${escapeHtml(book.author)} · ${escapeHtml(book.publisher)}</span>
      </button>
    `
    )
    .join('');

  el.searchSuggest.hidden = false;
}

/* ==========================================================================
   도서 상세 모달 + 독자 리뷰 (Fetch + LocalStorage)
   ========================================================================== */
function getBookReviews(bookId) {
  const base = state.fetchedReviews[bookId] || [];
  const custom = state.userReviews[bookId] || [];
  return [...custom, ...base];
}

function openBookDetail(bookId) {
  const book = state.books.find((b) => b.id === bookId);
  if (!book) return;

  state.activeDetailBookId = bookId;
  state.detailQty = 1;
  recordRecentBook(bookId);

  const salePrice = calcSalePrice(book.price, book.discountRate);
  const isWished = state.wishlist.includes(book.id);
  const reviews = getBookReviews(book.id);

  el.detailBookTitle.textContent = book.title;
  el.bookDetailBody.innerHTML = `
    <div class="detail-top">
      <div class="detail-cover-wrap">
        <img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)} 표지" referrerpolicy="no-referrer" />
      </div>
      <div>
        <div class="detail-meta-kicker">
          ${escapeHtml(book.category)} · ${escapeHtml(book.subCategory)} · ${escapeHtml(book.badge)}
        </div>
        <h3 class="detail-title">${escapeHtml(book.title)}</h3>
        <p class="detail-subtitle">${escapeHtml(book.subtitle)}</p>

        <div class="detail-specs">
          <div><span class="detail-spec-label">저자</span><strong>${escapeHtml(book.author)}</strong></div>
          <div><span class="detail-spec-label">출판사</span><strong>${escapeHtml(book.publisher)}</strong></div>
          <div><span class="detail-spec-label">출간일</span><span class="tabular-nums">${escapeHtml(book.pubDate)}</span></div>
          <div><span class="detail-spec-label">쪽수</span><span class="tabular-nums">${book.pages}쪽</span></div>
          <div><span class="detail-spec-label">ISBN</span><span class="tabular-nums">${escapeHtml(book.isbn)}</span></div>
          <div><span class="detail-spec-label">평점</span><span class="star-accent tabular-nums">★ ${book.rating.toFixed(1)}</span></div>
        </div>

        <div class="today-price-row tabular-nums">
          <span class="price-discount">${book.discountRate}% 할인</span>
          <span class="price-sale">${formatWon(salePrice)}</span>
          <span class="price-origin">${formatWon(book.price)}</span>
        </div>

        <div class="detail-buy-row">
          <div class="qty-stepper" aria-label="수량 선택">
            <button type="button" id="detailQtyMinus" aria-label="수량 감소">-</button>
            <span id="detailQtyValue" class="tabular-nums">1</span>
            <button type="button" id="detailQtyPlus" aria-label="수량 증가">+</button>
          </div>
          <button type="button" class="btn-green" id="detailAddCartBtn">장바구니 담기</button>
          <button type="button" class="btn-primary" id="detailBuyNowBtn">바로 구매</button>
          <button type="button" class="btn-outline" id="detailWishBtn">
            ${isWished ? '♥ 찜완료' : '♡ 찜하기'}
          </button>
        </div>
      </div>
    </div>

    <div class="detail-section">
      <h3>책 소개</h3>
      <p class="detail-desc">${escapeHtml(book.description)}</p>
    </div>

    <div class="detail-section">
      <h3>목차 미리보기</h3>
      <ul class="toc-list">
        ${book.toc.map((chapter) => `<li>${escapeHtml(chapter)}</li>`).join('')}
      </ul>
    </div>

    <div class="detail-section">
      <h3>독자 리뷰 <span class="tabular-nums">(${reviews.length})</span></h3>
      <form class="review-form" id="reviewSubmitForm">
        <div class="review-form-row">
          <input type="text" id="reviewAuthorInput" class="form-input" placeholder="작성자 이름" maxlength="20" required />
          <select id="reviewRatingSelect" class="form-select" aria-label="별점 선택">
            <option value="5">★★★★★ (5점)</option>
            <option value="4">★★★★☆ (4점)</option>
            <option value="3">★★★☆☆ (3점)</option>
            <option value="2">★★☆☆☆ (2점)</option>
            <option value="1">★☆☆☆☆ (1점)</option>
          </select>
        </div>
        <textarea id="reviewContentInput" class="form-textarea" placeholder="이 책에 대한 감상평을 남겨보세요." maxlength="240" required></textarea>
        <div>
          <button type="submit" class="btn-primary">리뷰 등록</button>
        </div>
      </form>

      <div class="review-list" id="detailReviewList">
        ${
          reviews.length
            ? reviews
                .map(
                  (rev) => `
                  <article class="review-item">
                    <div class="review-item-head">
                      <span><strong>${escapeHtml(rev.author)}</strong> · <span class="star-accent">${'★'.repeat(rev.rating)}</span></span>
                      <span class="tabular-nums">${escapeHtml(rev.date)}</span>
                    </div>
                    <p class="review-item-content">${escapeHtml(rev.content)}</p>
                  </article>
                `
                )
                .join('')
            : '<p class="detail-desc">아직 등록된 리뷰가 없습니다. 첫 번째 리뷰를 남겨보세요!</p>'
        }
      </div>
    </div>
  `;

  openModal(el.bookDetailModal);
  bindDetailModalEvents(book);
}

function bindDetailModalEvents(book) {
  const qtyVal = document.getElementById('detailQtyValue');
  document.getElementById('detailQtyMinus').addEventListener('click', () => {
    if (state.detailQty > 1) {
      state.detailQty -= 1;
      qtyVal.textContent = String(state.detailQty);
    }
  });
  document.getElementById('detailQtyPlus').addEventListener('click', () => {
    if (state.detailQty < 20) {
      state.detailQty += 1;
      qtyVal.textContent = String(state.detailQty);
    }
  });

  document.getElementById('detailAddCartBtn').addEventListener('click', () => {
    addToCart(book.id, state.detailQty);
  });

  document.getElementById('detailBuyNowBtn').addEventListener('click', () => {
    addToCart(book.id, state.detailQty, false);
    closeModal(el.bookDetailModal);
    openCartDrawer();
  });

  document.getElementById('detailWishBtn').addEventListener('click', (e) => {
    toggleWishlist(book.id);
    const wished = state.wishlist.includes(book.id);
    e.currentTarget.textContent = wished ? '♥ 찜완료' : '♡ 찜하기';
  });

  document.getElementById('reviewSubmitForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const author = document.getElementById('reviewAuthorInput').value.trim();
    const rating = Number(document.getElementById('reviewRatingSelect').value);
    const content = document.getElementById('reviewContentInput').value.trim();
    if (!author || !content) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const nextReview = {
      id: `user-rev-${Date.now()}`,
      author,
      rating,
      date: todayStr,
      content,
    };

    if (!state.userReviews[book.id]) {
      state.userReviews[book.id] = [];
    }
    state.userReviews[book.id].unshift(nextReview);
    storage.set(STORAGE_KEYS.reviews, state.userReviews);

    showToast('독자 리뷰가 등록되었습니다.');
    openBookDetail(book.id);
    renderCatalog();
  });
}

/* ==========================================================================
   장바구니 (Cart Drawer) & 주문결제 (Checkout)
   ========================================================================== */
function addToCart(bookId, qty = 1, notify = true) {
  const book = state.books.find((b) => b.id === bookId);
  if (!book) return;

  const existing = state.cart.find((item) => item.id === bookId);
  if (existing) {
    existing.qty = Math.min(20, existing.qty + qty);
  } else {
    state.cart.push({ id: bookId, qty });
  }

  storage.set(STORAGE_KEYS.cart, state.cart);
  updateBadges();
  if (notify) {
    showToast(`"${book.title}"을(를) 장바구니에 담았습니다.`);
  }
}

function updateCartQty(bookId, delta) {
  const item = state.cart.find((c) => c.id === bookId);
  if (!item) return;

  item.qty += delta;
  if (item.qty <= 0) {
    state.cart = state.cart.filter((c) => c.id !== bookId);
  }

  storage.set(STORAGE_KEYS.cart, state.cart);
  updateBadges();
  renderCartDrawer();
}

function removeCartItem(bookId) {
  state.cart = state.cart.filter((c) => c.id !== bookId);
  storage.set(STORAGE_KEYS.cart, state.cart);
  updateBadges();
  renderCartDrawer();
}

function computeCartTotals() {
  let subtotal = 0;
  let itemCount = 0;

  state.cart.forEach((item) => {
    const book = state.books.find((b) => b.id === item.id);
    if (!book) return;
    subtotal += calcSalePrice(book.price, book.discountRate) * item.qty;
    itemCount += item.qty;
  });

  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const couponApplied = state.couponClaimed && state.useCouponInCart && subtotal >= 10000;
  const couponDiscount = couponApplied ? COUPON_DISCOUNT : 0;
  const total = Math.max(0, subtotal + shipping - couponDiscount);

  return { subtotal, itemCount, shipping, couponDiscount, couponApplied, total };
}

function openCartDrawer() {
  renderCartDrawer();
  openModal(el.cartDrawer);
}

function renderCartDrawer() {
  const { subtotal, itemCount, shipping, couponDiscount, total } = computeCartTotals();
  el.drawerCartCount.textContent = `(${itemCount})`;

  if (!state.cart.length) {
    el.cartDrawerBody.innerHTML = `
      <div class="grid-state-box">
        <h3>장바구니가 비어 있습니다</h3>
        <p>읽고 싶은 도서를 장바구니에 담아보세요.</p>
        <button type="button" class="btn-primary" data-close-modal="cartDrawer">도서 둘러보기</button>
      </div>
    `;
    el.cartDrawerFooter.innerHTML = '';
    return;
  }

  const remain = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const ratio = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

  el.cartDrawerBody.innerHTML = `
    <div class="shipping-meter">
      ${
        remain === 0
          ? '<strong>무료배송 혜택</strong>이 적용되었습니다!'
          : `<strong class="tabular-nums">${formatWon(remain)}</strong> 더 담으면 무료배송`
      }
      <div class="shipping-bar-track">
        <div class="shipping-bar-fill" style="width: ${ratio}%"></div>
      </div>
    </div>

    ${state.cart
      .map((item) => {
        const book = state.books.find((b) => b.id === item.id);
        if (!book) return '';
        const unitPrice = calcSalePrice(book.price, book.discountRate);
        return `
          <div class="cart-item">
            <img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)} 표지" referrerpolicy="no-referrer" />
            <div>
              <h4 class="cart-item-title">${escapeHtml(book.title)}</h4>
              <div class="cart-item-meta">${escapeHtml(book.author)} · ${formatWon(unitPrice)}</div>
              <div class="cart-item-controls">
                <div class="qty-stepper">
                  <button type="button" data-cart-minus="${escapeHtml(book.id)}" aria-label="수량 감소">-</button>
                  <span class="tabular-nums">${item.qty}</span>
                  <button type="button" data-cart-plus="${escapeHtml(book.id)}" aria-label="수량 증가">+</button>
                </div>
                <strong class="tabular-nums">${formatWon(unitPrice * item.qty)}</strong>
                <button type="button" class="text-btn" data-cart-remove="${escapeHtml(book.id)}">삭제</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('')}
  `;

  el.cartDrawerFooter.innerHTML = `
    ${
      state.couponClaimed
        ? `
        <label class="coupon-toggle-row">
          <span>선착순 미션 쿠폰 (3,000원 할인)</span>
          <input type="checkbox" id="cartCouponCheckbox" ${state.useCouponInCart ? 'checked' : ''} />
        </label>
      `
        : ''
    }
    <div class="cart-summary-row tabular-nums">
      <span>상품 금액</span>
      <span>${formatWon(subtotal)}</span>
    </div>
    <div class="cart-summary-row tabular-nums">
      <span>배송비</span>
      <span>${shipping === 0 ? '무료' : formatWon(shipping)}</span>
    </div>
    ${
      couponDiscount > 0
        ? `<div class="cart-summary-row tabular-nums"><span>쿠폰 할인</span><span>-${formatWon(couponDiscount)}</span></div>`
        : ''
    }
    <div class="cart-summary-total tabular-nums">
      <span>결제 예정 금액</span>
      <span>${formatWon(total)}</span>
    </div>
    <button type="button" class="btn-primary" id="proceedCheckoutBtn" style="width: 100%;">
      주문하기 (${formatWon(total)})
    </button>
  `;

  const couponCheck = document.getElementById('cartCouponCheckbox');
  if (couponCheck) {
    couponCheck.addEventListener('change', (e) => {
      state.useCouponInCart = e.target.checked;
      renderCartDrawer();
    });
  }

  document.getElementById('proceedCheckoutBtn').addEventListener('click', () => {
    closeModal(el.cartDrawer);
    openCheckoutModal();
  });
}

function openCheckoutModal() {
  const { subtotal, shipping, couponDiscount, total, itemCount } = computeCartTotals();

  el.checkoutModalBody.innerHTML = `
    <form class="checkout-form" id="checkoutForm">
      <div class="info-card">
        <div class="info-card-head">
          <strong>주문 요약</strong>
          <span class="tabular-nums">총 ${itemCount}권</span>
        </div>
        <div class="cart-summary-row tabular-nums"><span>상품 합계</span><span>${formatWon(subtotal)}</span></div>
        <div class="cart-summary-row tabular-nums"><span>배송비</span><span>${shipping === 0 ? '무료' : formatWon(shipping)}</span></div>
        ${
          couponDiscount > 0
            ? `<div class="cart-summary-row tabular-nums"><span>쿠폰 할인</span><span>-${formatWon(couponDiscount)}</span></div>`
            : ''
        }
        <div class="cart-summary-total tabular-nums"><span>최종 결제 금액</span><span>${formatWon(total)}</span></div>
      </div>

      <div class="form-field">
        <label for="orderName">받는 분 성함</label>
        <input type="text" id="orderName" class="form-input" placeholder="홍길동" required />
      </div>
      <div class="form-field">
        <label for="orderPhone">연락처</label>
        <input type="tel" id="orderPhone" class="form-input" placeholder="010-1234-5678" required />
      </div>
      <div class="form-field">
        <label for="orderAddress">배송지 주소</label>
        <input type="text" id="orderAddress" class="form-input" placeholder="서울특별시 종로구 종로 1" required />
      </div>
      <div class="form-field">
        <label for="orderPayMethod">결제 수단</label>
        <select id="orderPayMethod" class="form-select">
          <option value="신용/체크카드">신용/체크카드</option>
          <option value="간편결제">간편결제</option>
          <option value="무통장입금">무통장입금</option>
        </select>
      </div>
      <button type="submit" class="btn-green" style="width: 100%; padding: 12px;">
        ${formatWon(total)} 결제 완료하기
      </button>
    </form>
  `;

  openModal(el.checkoutModal);

  document.getElementById('checkoutForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const orderNumber = `SJ-${Date.now().toString().slice(-6)}`;
    const recipient = document.getElementById('orderName').value.trim();
    const address = document.getElementById('orderAddress').value.trim();
    const payMethod = document.getElementById('orderPayMethod').value;

    const itemsSnapshot = state.cart
      .map((item) => {
        const book = state.books.find((b) => b.id === item.id);
        return book ? { title: book.title, qty: item.qty } : null;
      })
      .filter(Boolean);

    const newOrder = {
      orderNumber,
      date: new Date().toLocaleDateString('ko-KR'),
      recipient,
      address,
      payMethod,
      total,
      status: '배송 준비중',
      items: itemsSnapshot,
    };

    state.orders.unshift(newOrder);
    storage.set(STORAGE_KEYS.orders, state.orders);

    state.cart = [];
    state.useCouponInCart = false;
    storage.set(STORAGE_KEYS.cart, state.cart);
    updateBadges();

    el.checkoutModalBody.innerHTML = `
      <div class="grid-state-box">
        <h3>주문이 정상적으로 접수되었습니다</h3>
        <p class="tabular-nums">주문번호: <strong>${escapeHtml(orderNumber)}</strong> · 결제금액 ${formatWon(total)}</p>
        <p>${escapeHtml(recipient)}님 (${escapeHtml(address)}) 앞으로 빠르게 발송해 드리겠습니다.</p>
        <button type="button" class="btn-primary" id="viewOrdersAfterPayBtn">주문배송 내역 보기</button>
      </div>
    `;
    document.getElementById('viewOrdersAfterPayBtn').addEventListener('click', () => {
      closeModal(el.checkoutModal);
      openOrdersModal();
    });
  });
}

/* ==========================================================================
   찜하기 / 최근 본 도서 / 쿠폰 / 공용 안내 모달
   ========================================================================== */
function toggleWishlist(bookId) {
  const book = state.books.find((b) => b.id === bookId);
  if (!book) return;

  if (state.wishlist.includes(bookId)) {
    state.wishlist = state.wishlist.filter((id) => id !== bookId);
    showToast(`"${book.title}" 찜 목록에서 제거했습니다.`);
  } else {
    state.wishlist.unshift(bookId);
    showToast(`"${book.title}"을(를) 찜한 도서에 추가했습니다.`);
  }

  storage.set(STORAGE_KEYS.wishlist, state.wishlist);
  updateBadges();
  renderCatalog();
}

function recordRecentBook(bookId) {
  state.recentIds = [bookId, ...state.recentIds.filter((id) => id !== bookId)].slice(0, 8);
  storage.set(STORAGE_KEYS.recent, state.recentIds);
  updateBadges();
  renderRecentPopover();
}

function renderRecentPopover() {
  const recentBooks = state.recentIds
    .map((id) => state.books.find((b) => b.id === id))
    .filter(Boolean);

  if (!recentBooks.length) {
    el.recentList.innerHTML = '<p style="padding: 16px; text-align: center; color: #6b7280; font-size: 13px;">최근 본 도서가 없습니다.</p>';
    return;
  }

  el.recentList.innerHTML = recentBooks
    .map(
      (book) => `
      <button type="button" class="recent-item" data-open-book="${escapeHtml(book.id)}">
        <img src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)} 표지" referrerpolicy="no-referrer" />
        <div>
          <div class="recent-item-title">${escapeHtml(book.title)}</div>
          <div class="recent-item-price tabular-nums">${formatWon(calcSalePrice(book.price, book.discountRate))}</div>
        </div>
      </button>
    `
    )
    .join('');
}

function renderCouponCardState() {
  if (state.couponClaimed) {
    el.claimCouponBtn.classList.add('is-claimed');
    el.missionTitle.innerHTML = '선착순 3,000원 쿠폰<br />발급 완료!';
    el.missionStatus.textContent = '장바구니에서 바로 사용 가능';
  } else {
    el.claimCouponBtn.classList.remove('is-claimed');
    el.missionTitle.innerHTML = '미션 수행하고<br />선착순 3,000원 쿠폰 받기';
    el.missionStatus.textContent = '클릭하여 즉시 발급';
  }
}

function claimMissionCoupon() {
  if (state.couponClaimed) {
    showToast('이미 발급된 3,000원 쿠폰이 있습니다. 장바구니에서 사용해 보세요!');
    return;
  }
  state.couponClaimed = true;
  state.useCouponInCart = true;
  storage.set(STORAGE_KEYS.coupon, true);
  renderCouponCardState();
  showToast('축하합니다! 3,000원 도서 할인 쿠폰이 발급되었습니다.');
}

function updateBadges() {
  const cartTotalQty = state.cart.reduce((sum, item) => sum + item.qty, 0);
  el.headerCartCount.textContent = String(cartTotalQty);
  el.utilWishlistCount.textContent = String(state.wishlist.length);
  el.recentCountBadge.textContent = String(state.recentIds.length);
}

/* 공용 정보 모달 열기 헬퍼들 */
function openWishlistModal() {
  const wishedBooks = state.wishlist
    .map((id) => state.books.find((b) => b.id === id))
    .filter(Boolean);

  el.infoModalTitle.textContent = `찜한 도서 (${wishedBooks.length})`;
  if (!wishedBooks.length) {
    el.infoModalBody.innerHTML = `
      <div class="grid-state-box">
        <h3>찜한 도서가 아직 없습니다</h3>
        <p>도서 카드의 하트 버튼을 눌러 관심 도서를 모아보세요.</p>
      </div>
    `;
  } else {
    el.infoModalBody.innerHTML = `
      <div class="info-list">
        ${wishedBooks
          .map(
            (b) => `
            <div class="info-card" style="display:flex; align-items:center; justify-content:space-between; gap:14px;">
              <div style="display:flex; align-items:center; gap:14px;">
                <img src="${escapeHtml(b.cover)}" alt="${escapeHtml(b.title)}" style="width:48px; border-radius:4px;" referrerpolicy="no-referrer" />
                <div>
                  <strong>${escapeHtml(b.title)}</strong>
                  <div style="font-size:13px; color:#6b7280;">${escapeHtml(b.author)} · ${formatWon(calcSalePrice(b.price, b.discountRate))}</div>
                </div>
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" class="btn-outline" data-info-open-book="${escapeHtml(b.id)}">상세</button>
                <button type="button" class="btn-green" data-add-cart="${escapeHtml(b.id)}">담기</button>
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  }
  openModal(el.infoModal);
}

function openOrdersModal() {
  el.infoModalTitle.textContent = `주문 / 배송 조회 (${state.orders.length})`;
  if (!state.orders.length) {
    el.infoModalBody.innerHTML = `
      <div class="grid-state-box">
        <h3>주문 내역이 없습니다</h3>
        <p>장바구니에서 도서를 주문하면 실시간으로 이곳에서 확인할 수 있습니다.</p>
      </div>
    `;
  } else {
    el.infoModalBody.innerHTML = `
      <div class="info-list">
        ${state.orders
          .map(
            (ord) => `
            <div class="info-card">
              <div class="info-card-head">
                <strong class="tabular-nums">주문번호 ${escapeHtml(ord.orderNumber)}</strong>
                <span style="color:#3d8b37; font-weight:700; font-size:13px;">${escapeHtml(ord.status)}</span>
              </div>
              <div style="font-size:13px; color:#6b7280; margin-bottom:8px;">
                ${escapeHtml(ord.date)} · ${escapeHtml(ord.recipient)} · ${escapeHtml(ord.payMethod)}
              </div>
              <div style="font-size:14px; margin-bottom:6px;">
                ${ord.items.map((it) => `${escapeHtml(it.title)} (${it.qty}권)`).join(', ')}
              </div>
              <strong class="tabular-nums">결제 금액: ${formatWon(ord.total)}</strong>
            </div>
          `
          )
          .join('')}
      </div>
    `;
  }
  openModal(el.infoModal);
}

function openAllEventsModal() {
  el.infoModalTitle.textContent = '진행 중인 기획전 · 이벤트';
  el.infoModalBody.innerHTML = `
    <div class="info-list">
      ${state.banners
        .map(
          (b, idx) => `
          <div class="info-card">
            <div class="info-card-head">
              <strong>${idx + 1}. ${escapeHtml(b.title.replace('\n', ' '))}</strong>
              <span style="font-size:12px; color:#2d3a8c; font-weight:600;">${escapeHtml(b.kicker)}</span>
            </div>
            <p style="margin:0 0 12px; font-size:14px; color:#4b5563;">${escapeHtml(b.subtitle)}</p>
            <button type="button" class="btn-outline" data-event-idx="${idx}">${escapeHtml(b.ctaText)}</button>
          </div>
        `
        )
        .join('')}
    </div>
  `;
  openModal(el.infoModal);
}

function openHelpModal() {
  el.infoModalTitle.textContent = '고객센터 · 프로젝트 안내';
  el.infoModalBody.innerHTML = `
    <div class="info-list">
      <div class="info-card">
        <strong>배송 및 할인 안내</strong>
        <p style="margin:8px 0 0; font-size:14px; color:#4b5563;">
          전 도서 10% 상시 할인이 적용되며, 15,000원 이상 구매 시 무료배송됩니다.
          우측 상단 미션 카드를 클릭하면 3,000원 즉시 할인 쿠폰을 발급받을 수 있습니다.
        </p>
      </div>
      <div class="info-card">
        <strong>기술 스택 (웹 과제용 구현)</strong>
        <p style="margin:8px 0 0; font-size:14px; color:#4b5563;">
          외부 UI 프레임워크 없이 순수 HTML5, CSS3, Vanilla JavaScript(ES Modules) 및
          <code>fetch()</code> API(<code>./data/books.json</code>, <code>./data/banners.json</code>, <code>./data/reviews.json</code>)로 구현되었습니다.
        </p>
      </div>
    </div>
  `;
  openModal(el.infoModal);
}

/* ==========================================================================
   모달 열기 / 닫기 헬퍼
   ========================================================================== */
function openModal(backdropEl) {
  backdropEl.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(backdropEl) {
  backdropEl.hidden = true;
  const anyOpen = [el.bookDetailModal, el.cartDrawer, el.checkoutModal, el.infoModal].some(
    (m) => !m.hidden
  );
  if (!anyOpen) {
    document.body.style.overflow = '';
  }
}

/* ==========================================================================
   이벤트 바인딩
   ========================================================================== */
function bindStaticEvents() {
  // 로고 클릭 시 전체 초기화
  document.getElementById('logoResetBtn').addEventListener('click', (e) => {
    e.preventDefault();
    resetAllFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // 상단 브랜드 채널 탭
  document.querySelectorAll('.utility-brands .brand-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyCatalogFilter(btn.dataset.channel, true);
    });
  });

  // 상단 유틸리티 & 헤더 버튼들
  document.getElementById('openCartBtn').addEventListener('click', openCartDrawer);
  document.getElementById('openWishlistBtn').addEventListener('click', openWishlistModal);
  document.getElementById('openWishlistUtilBtn').addEventListener('click', openWishlistModal);
  document.getElementById('openOrdersBtn').addEventListener('click', openOrdersModal);
  document.getElementById('openCouponModalBtn').addEventListener('click', claimMissionCoupon);
  document.getElementById('openHelpBtn').addEventListener('click', openHelpModal);

  // 검색 폼 & 자동완성
  el.searchInput.addEventListener('input', renderSearchSuggestions);
  el.searchClearBtn.addEventListener('click', () => {
    el.searchInput.value = '';
    state.searchQuery = '';
    el.searchClearBtn.hidden = true;
    el.searchSuggest.hidden = true;
    renderCatalog();
  });

  el.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.searchQuery = el.searchInput.value.trim();
    state.searchScope = el.searchScope.value;
    el.searchSuggest.hidden = true;
    renderCatalog();
    document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
  });

  el.searchSuggest.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-suggest-book]');
    if (!btn) return;
    el.searchSuggest.hidden = true;
    openBookDetail(btn.dataset.suggestBook);
  });

  // 내비게이션 카테고리 & 메가메뉴
  el.categoryMenuBtn.addEventListener('click', () => {
    const isExpanded = el.categoryMenuBtn.getAttribute('aria-expanded') === 'true';
    el.categoryMenuBtn.setAttribute('aria-expanded', String(!isExpanded));
    el.categoryMegaPanel.hidden = isExpanded;
  });

  document.querySelectorAll('[data-nav-category]').forEach((btn) => {
    btn.addEventListener('click', () => applyCatalogFilter(btn.dataset.navCategory, true));
  });
  document.querySelectorAll('[data-nav-filter]').forEach((btn) => {
    btn.addEventListener('click', () => applyCatalogFilter(btn.dataset.navFilter, true));
  });

  el.categoryMegaPanel.addEventListener('click', (e) => {
    const catBtn = e.target.closest('[data-mega-category]');
    const filterBtn = e.target.closest('[data-mega-filter]');
    if (catBtn) {
      applyCatalogFilter(catBtn.dataset.megaCategory, true);
    } else if (filterBtn) {
      applyCatalogFilter(filterBtn.dataset.megaFilter, true);
    }
    el.categoryMegaPanel.hidden = true;
    el.categoryMenuBtn.setAttribute('aria-expanded', 'false');
  });

  document.getElementById('navMissionBtn').addEventListener('click', claimMissionCoupon);
  document.getElementById('navEventsBtn').addEventListener('click', openAllEventsModal);
  document.getElementById('navResetAllBtn').addEventListener('click', () => {
    resetAllFilters();
    document.getElementById('catalogSection').scrollIntoView({ behavior: 'smooth' });
  });

  // 히어로 캐러셀 & 우측 카드
  el.heroPrevBtn.addEventListener('click', () => {
    stepBanner(-1);
    startBannerAutoplay();
  });
  el.heroNextBtn.addEventListener('click', () => {
    stepBanner(1);
    startBannerAutoplay();
  });
  el.heroPauseBtn.addEventListener('click', () => {
    state.bannerPaused = !state.bannerPaused;
    el.heroPauseIcon.textContent = state.bannerPaused ? '▶' : '❚❚';
    el.heroPauseBtn.setAttribute(
      'aria-label',
      state.bannerPaused ? '자동 재생 시작' : '자동 재생 일시정지'
    );
    if (state.bannerPaused) stopBannerAutoplay();
    else startBannerAutoplay();
  });
  el.heroAllEventsBtn.addEventListener('click', openAllEventsModal);

  const openSpotlight = () => openBookDetail('book-06');
  el.heroSpotlightCard.addEventListener('click', openSpotlight);
  el.heroSpotlightCard.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openSpotlight();
    }
  });
  el.claimCouponBtn.addEventListener('click', claimMissionCoupon);

  // 퀵 아이콘 메뉴
  document.querySelectorAll('.quick-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.quick;
      switch (action) {
        case 'events':
          openAllEventsModal();
          break;
        case 'coupon':
          claimMissionCoupon();
          break;
        case 'discount':
          state.sortBy = 'priceAsc';
          el.sortSelect.value = 'priceAsc';
          applyCatalogFilter('all', true);
          showToast('가격이 낮은 도서부터 정렬했습니다.');
          break;
        case 'best':
          applyCatalogFilter('best', true);
          break;
        case 'new':
          applyCatalogFilter('new', true);
          break;
        case 'ebook':
          applyCatalogFilter('eBook', true);
          break;
        case 'today':
          document.getElementById('todayPickSection').scrollIntoView({ behavior: 'smooth' });
          break;
        case 'it':
          applyCatalogFilter('IT·컴퓨터', true);
          break;
        case 'economy':
          applyCatalogFilter('경제·경영', true);
          break;
        case 'wishlist':
          openWishlistModal();
          break;
        default:
          break;
      }
    });
  });

  // 오늘의 선택 탭 & 이벤트 위임
  el.todayTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.inline-tab');
    if (!tab) return;
    state.todayCategory = tab.dataset.todayCat;
    el.todayTabs.querySelectorAll('.inline-tab').forEach((t) => {
      const active = t === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    state.todaySelectedId = null;
    renderTodaySection();
  });

  el.todayMoreBtn.addEventListener('click', () => {
    applyCatalogFilter(state.todayCategory, true);
  });

  el.todayShowcase.addEventListener('click', (e) => {
    const thumb = e.target.closest('[data-select-today]');
    if (thumb) {
      state.todaySelectedId = thumb.dataset.selectToday;
      renderTodaySection();
      return;
    }
    const cartBtn = e.target.closest('[data-add-cart]');
    if (cartBtn) {
      addToCart(cartBtn.dataset.addCart, 1);
      return;
    }
    const openBtn = e.target.closest('[data-open-book]');
    if (openBtn) {
      openBookDetail(openBtn.dataset.openBook);
    }
  });

  // 카탈로그 필터, 정렬, 카드 이벤트 위임
  el.catalogFilterTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    applyCatalogFilter(btn.dataset.cat, false);
  });

  el.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderCatalog();
  });

  el.resetFiltersBtn.addEventListener('click', resetAllFilters);

  el.bookGrid.addEventListener('click', (e) => {
    const wishBtn = e.target.closest('[data-toggle-wish]');
    if (wishBtn) {
      e.stopPropagation();
      toggleWishlist(wishBtn.dataset.toggleWish);
      return;
    }
    const cartBtn = e.target.closest('[data-add-cart]');
    if (cartBtn) {
      e.stopPropagation();
      addToCart(cartBtn.dataset.addCart, 1);
      return;
    }
    const openTarget = e.target.closest('[data-open-book]');
    if (openTarget) {
      openBookDetail(openTarget.dataset.openBook);
    }
  });

  // 장바구니 드로어 이벤트 위임
  el.cartDrawerBody.addEventListener('click', (e) => {
    const minus = e.target.closest('[data-cart-minus]');
    if (minus) {
      updateCartQty(minus.dataset.cartMinus, -1);
      return;
    }
    const plus = e.target.closest('[data-cart-plus]');
    if (plus) {
      updateCartQty(plus.dataset.cartPlus, 1);
      return;
    }
    const remove = e.target.closest('[data-cart-remove]');
    if (remove) {
      removeCartItem(remove.dataset.cartRemove);
      return;
    }
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(document.getElementById(closeBtn.dataset.closeModal));
    }
  });

  // 공용 모달 내부 클릭 위임
  el.infoModalBody.addEventListener('click', (e) => {
    const openBookBtn = e.target.closest('[data-info-open-book]');
    if (openBookBtn) {
      closeModal(el.infoModal);
      openBookDetail(openBookBtn.dataset.infoOpenBook);
      return;
    }
    const cartBtn = e.target.closest('[data-add-cart]');
    if (cartBtn) {
      addToCart(cartBtn.dataset.addCart, 1);
      return;
    }
    const eventBtn = e.target.closest('[data-event-idx]');
    if (eventBtn) {
      const idx = Number(eventBtn.dataset.eventIdx);
      const banner = state.banners[idx];
      closeModal(el.infoModal);
      if (banner) handleBannerAction(banner);
    }
  });

  // 최근 본 도서 플로팅 팝오버
  el.recentToggleBtn.addEventListener('click', () => {
    el.recentPopover.hidden = !el.recentPopover.hidden;
  });

  el.clearRecentBtn.addEventListener('click', () => {
    state.recentIds = [];
    storage.set(STORAGE_KEYS.recent, []);
    updateBadges();
    renderRecentPopover();
  });

  el.recentList.addEventListener('click', (e) => {
    const item = e.target.closest('[data-open-book]');
    if (!item) return;
    el.recentPopover.hidden = true;
    openBookDetail(item.dataset.openBook);
  });

  // 푸터 버튼들
  document.querySelectorAll('[data-footer-cat]').forEach((btn) => {
    btn.addEventListener('click', () => applyCatalogFilter(btn.dataset.footerCat, true));
  });
  document.getElementById('footerOrdersBtn').addEventListener('click', openOrdersModal);
  document.getElementById('footerWishlistBtn').addEventListener('click', openWishlistModal);
  document.getElementById('footerCouponBtn').addEventListener('click', claimMissionCoupon);
  document.getElementById('footerHelpBtn').addEventListener('click', openHelpModal);

  // 모달 닫기 버튼 & 백드롭 클릭
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [el.bookDetailModal, el.cartDrawer, el.checkoutModal, el.infoModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(backdrop);
      }
    });
  });

  // 바깥 영역 클릭 시 자동완성 / 최근 본 도서 팝오버 닫기
  document.addEventListener('click', (e) => {
    if (!el.searchForm.contains(e.target)) {
      el.searchSuggest.hidden = true;
    }
    if (!e.target.closest('.floating-recent-wrap')) {
      el.recentPopover.hidden = true;
    }
    if (!e.target.closest('.main-nav')) {
      el.categoryMegaPanel.hidden = true;
      el.categoryMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // ESC 키로 열려있는 모달/팝오버 닫기
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    [el.bookDetailModal, el.cartDrawer, el.checkoutModal, el.infoModal].forEach((m) => {
      if (!m.hidden) closeModal(m);
    });
    el.recentPopover.hidden = true;
    el.searchSuggest.hidden = true;
    el.categoryMegaPanel.hidden = true;
    el.categoryMenuBtn.setAttribute('aria-expanded', 'false');
  });
}

// 앱 시작
init();
