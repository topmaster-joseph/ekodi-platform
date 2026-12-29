-- 전자문서 「각자 검토」(2026-12-29 회장 지시: 모이지 않고 임원이 각자 독립적으로 검토하고, 모두 마치면 공개).
-- 기존 표와 순차 서명은 그대로 두고 표 두 개만 더한다. 안건과 제출한 의견은 고치거나 지울 수 없다.
CREATE TABLE IF NOT EXISTS cgma_edoc_review_items (
  doc_id TEXT PRIMARY KEY,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cgma_edoc_reviews (
  doc_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  answers_json TEXT NOT NULL,
  opinion TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (doc_id,seq)
);
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_review_items_no_update BEFORE UPDATE ON cgma_edoc_review_items
BEGIN
  SELECT RAISE(ABORT,'review items are immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_review_items_no_delete BEFORE DELETE ON cgma_edoc_review_items
BEGIN
  SELECT RAISE(ABORT,'review items are never deleted');
END;
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_reviews_no_update BEFORE UPDATE ON cgma_edoc_reviews
BEGIN
  SELECT RAISE(ABORT,'a submitted review is immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_reviews_no_delete BEFORE DELETE ON cgma_edoc_reviews
BEGIN
  SELECT RAISE(ABORT,'a submitted review is never deleted');
END;
