/**
 * api.js — Fetch API 데이터 통신 및 로컬 스토리지 유틸리티 모듈
 * 모든 도서, 배너, 리뷰 데이터를 fetch()로 비동기 로드합니다.
 */

const CACHE_VERSION = '20261222';

const ENDPOINTS = {
  books: ['./data/books.json', './public/data/books.json'],
  banners: ['./data/banners.json', './public/data/banners.json'],
  reviews: ['./data/reviews.json', './public/data/reviews.json'],
};

let resolvedAssetPrefix = './';

/**
 * 캐시 우회 + 경로 폴백(루트 / public) 지원 JSON Fetch 함수
 * @param {string[]} candidates 시도할 요청 경로 목록
 * @returns {Promise<any>} 파싱된 JSON 데이터
 */
export async function fetchJsonWithFallback(candidates) {
  let lastError = null;

  for (const rawUrl of candidates) {
    const url = `${rawUrl}?v=${CACHE_VERSION}`;
    try {
      const response = await fetch(url, {
        cache: 'no-cache',
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        if (rawUrl.startsWith('./public/')) {
          resolvedAssetPrefix = './public/';
        }
        return await response.json();
      }
      lastError = new Error(`데이터 요청 실패 (${response.status}): ${rawUrl}`);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('데이터를 불러올 수 없습니다.');
}

export async function fetchBooks() {
  const books = await fetchJsonWithFallback(ENDPOINTS.books);
  return books.map((book) => ({
    ...book,
    cover: book.cover.startsWith('./assets/')
      ? `${resolvedAssetPrefix}${book.cover.slice(2)}?v=${CACHE_VERSION}`
      : book.cover,
  }));
}

export function fetchBanners() {
  return fetchJsonWithFallback(ENDPOINTS.banners);
}

export function fetchReviewsMap() {
  return fetchJsonWithFallback(ENDPOINTS.reviews);
}

/**
 * 할인가 계산 (10원 단위 반올림)
 */
export function calcSalePrice(price, discountRate = 10) {
  return Math.round((price * (100 - discountRate)) / 1000) * 10;
}

/**
 * 원화 가격 포맷터
 */
export function formatWon(amount) {
  return `${Number(amount).toLocaleString('ko-KR')}원`;
}

/**
 * XSS 방지를 위한 안전한 HTML 문자열 이스케이프
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * LocalStorage 영속 상태 헬퍼
 */
export const storage = {
  get(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 스토리지 용량 초과 또는 프라이빗 모드 무시
    }
  },
};
