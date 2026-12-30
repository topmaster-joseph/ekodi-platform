-- 전자문서 「각자 검토」 본인 확인(2026-12-30 회장 지시): 검토자마다 지정한 에코디(구글) 계정으로 로그인해야 의결할 수 있다.
-- 요청을 시작한 뒤에는 지정한 계정을 바꾸거나 지울 수 없다. 의결할 때 확인된 계정은 문서 이력에 남는다.
CREATE TABLE IF NOT EXISTS cgma_edoc_signer_accounts (
  doc_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  email TEXT NOT NULL,
  PRIMARY KEY (doc_id,seq)
);
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_signer_accounts_locked BEFORE UPDATE ON cgma_edoc_signer_accounts
BEGIN
  SELECT RAISE(ABORT,'signer accounts are replaced, never edited');
END;
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_signer_accounts_keep BEFORE DELETE ON cgma_edoc_signer_accounts
WHEN (SELECT status FROM cgma_edoc_documents WHERE id=OLD.doc_id)<>'draft'
BEGIN
  SELECT RAISE(ABORT,'signer accounts are locked once the request started');
END;
CREATE TRIGGER IF NOT EXISTS trg_cgma_edoc_signer_accounts_draft_only BEFORE INSERT ON cgma_edoc_signer_accounts
WHEN (SELECT status FROM cgma_edoc_documents WHERE id=NEW.doc_id)<>'draft'
BEGIN
  SELECT RAISE(ABORT,'signer accounts are set before the request starts');
END;
