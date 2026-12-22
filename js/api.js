/**
 * api.js — Fetch API 데이터 통신 및 로컬 스토리지 유틸리티 모듈
 * 모든 도서, 배너, 리뷰 데이터를 fetch()로 비동기 로드합니다.
 */

const ENDPOINTS = {
  books: './data/books.json',
  banners: './data/banners.json',
  reviews: './data/reviews.json',
};

/**
 * 공통 JSON Fetch 래퍼 함수
 * @param {string} url 요청 경로
 * @returns {Promise<any>} 파싱된 JSON 데이터
 */
export async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`데이터 요청 실패 (${response.status}): ${url}`);
  }

  return response.json();
}

export function fetchBooks() {
  return fetchJson(ENDPOINTS.books);
}

export function fetchBanners() {
  return fetchJson(ENDPOINTS.banners);
}

export function fetchReviewsMap() {
  return fetchJson(ENDPOINTS.reviews);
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
