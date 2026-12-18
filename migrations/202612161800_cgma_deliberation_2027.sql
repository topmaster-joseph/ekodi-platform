-- CGMA deliberation storage; no grants or production member data seeded.
CREATE TABLE IF NOT EXISTS cgma_delib_feedback (
 year INTEGER NOT NULL CHECK(year=2027), owner TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner));
CREATE TABLE IF NOT EXISTS cgma_delib_feedback_history (
 year INTEGER NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL,
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner,revision));
CREATE TRIGGER IF NOT EXISTS cgma_delib_feedback_insert_history AFTER INSERT ON cgma_delib_feedback
 BEGIN INSERT INTO cgma_delib_feedback_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TRIGGER IF NOT EXISTS cgma_delib_feedback_update_history AFTER UPDATE ON cgma_delib_feedback
 BEGIN INSERT INTO cgma_delib_feedback_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TABLE IF NOT EXISTS cgma_delib_simulation (
 year INTEGER NOT NULL CHECK(year=2027), owner TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner));
CREATE TABLE IF NOT EXISTS cgma_delib_simulation_history (
 year INTEGER NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL,
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner,revision));
CREATE TRIGGER IF NOT EXISTS cgma_delib_simulation_insert_history AFTER INSERT ON cgma_delib_simulation
 BEGIN INSERT INTO cgma_delib_simulation_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TRIGGER IF NOT EXISTS cgma_delib_simulation_update_history AFTER UPDATE ON cgma_delib_simulation
 BEGIN INSERT INTO cgma_delib_simulation_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TABLE IF NOT EXISTS cgma_delib_chair_plan (
 year INTEGER NOT NULL CHECK(year=2027), owner TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner));
CREATE TABLE IF NOT EXISTS cgma_delib_chair_plan_history (
 year INTEGER NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL,
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner,revision));
CREATE TRIGGER IF NOT EXISTS cgma_delib_chair_plan_insert_history AFTER INSERT ON cgma_delib_chair_plan
 BEGIN INSERT INTO cgma_delib_chair_plan_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TRIGGER IF NOT EXISTS cgma_delib_chair_plan_update_history AFTER UPDATE ON cgma_delib_chair_plan
 BEGIN INSERT INTO cgma_delib_chair_plan_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TABLE IF NOT EXISTS cgma_delib_published_summary (
 year INTEGER NOT NULL CHECK(year=2027), owner TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner));
CREATE TABLE IF NOT EXISTS cgma_delib_published_summary_history (
 year INTEGER NOT NULL, owner TEXT NOT NULL, revision INTEGER NOT NULL,
 payload TEXT NOT NULL, updated_at TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(year,owner,revision));
CREATE TRIGGER IF NOT EXISTS cgma_delib_published_summary_insert_history AFTER INSERT ON cgma_delib_published_summary
 BEGIN INSERT INTO cgma_delib_published_summary_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
CREATE TRIGGER IF NOT EXISTS cgma_delib_published_summary_update_history AFTER UPDATE ON cgma_delib_published_summary
 BEGIN INSERT INTO cgma_delib_published_summary_history VALUES(NEW.year,NEW.owner,NEW.revision,NEW.payload,NEW.updated_at,NEW.actor); END;
