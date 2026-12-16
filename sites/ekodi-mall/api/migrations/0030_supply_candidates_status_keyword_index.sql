-- D1 읽기 절감(2026-12-06): 키워드별 imported 수 집계를 imported 행만 읽도록.
-- 원인: domeggook-curation.js의 상관 부분질의가 실행당 약 950만 행, 12월 월 D1 읽기의 94%를 사용.
CREATE INDEX IF NOT EXISTS idx_supply_candidates_status_keyword ON supply_candidates(status, keyword);
