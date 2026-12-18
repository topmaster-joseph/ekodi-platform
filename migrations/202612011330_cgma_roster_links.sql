CREATE TABLE IF NOT EXISTS cgma_roster_links (
 person_id TEXT PRIMARY KEY,
 tenant TEXT NOT NULL DEFAULT 'cheonggye' CHECK(tenant='cheonggye'),
 auth_user_id TEXT NOT NULL,
 proof TEXT NOT NULL CHECK(length(proof)=67 AND substr(proof,1,3)='v1:'),
 state TEXT NOT NULL CHECK(state IN ('pending','approved','revoked')),
 version TEXT NOT NULL,
 roster_no TEXT,
 store_id TEXT,
 reviewer_id TEXT,
 review_method TEXT,
 window_start INTEGER NOT NULL,
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 5),
 updated_at INTEGER NOT NULL,
 CHECK(state<>'approved' OR (roster_no IS NOT NULL AND store_id IS NOT NULL AND reviewer_id IS NOT NULL AND review_method IN ('in_person','registered_contact')))
);
CREATE UNIQUE INDEX IF NOT EXISTS cgma_roster_links_active_proof ON cgma_roster_links(proof) WHERE state='approved';
CREATE UNIQUE INDEX IF NOT EXISTS cgma_roster_links_active_no ON cgma_roster_links(roster_no) WHERE state='approved';
CREATE TABLE IF NOT EXISTS cgma_roster_link_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 person_id TEXT NOT NULL,
 version TEXT NOT NULL,
 action TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS cgma_roster_link_audit_insert AFTER INSERT ON cgma_roster_links BEGIN
 INSERT INTO cgma_roster_link_audit(person_id,version,action,actor_id,created_at) VALUES(NEW.person_id,NEW.version,NEW.state,NEW.auth_user_id,NEW.updated_at);
END;
CREATE TRIGGER IF NOT EXISTS cgma_roster_link_audit_update AFTER UPDATE ON cgma_roster_links BEGIN
 INSERT INTO cgma_roster_link_audit(person_id,version,action,actor_id,created_at) VALUES(NEW.person_id,NEW.version,NEW.state,CASE WHEN NEW.state IN ('approved','revoked') THEN NEW.reviewer_id ELSE NEW.auth_user_id END,NEW.updated_at);
END;
