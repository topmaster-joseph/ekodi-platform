-- 청계면상인회 2027년 예산안 = 2026년 예산과 동일 (회장 지시 2026-12-04).
-- 1) EKODI 회계에 2026년 예산 항목이 있으면 그대로 복사, 2) 없으면 2026년 원본(구글시트 '예결산2026') 예산액으로 작성.
-- 2027년 예산이 이미 있으면 아무것도 바꾸지 않는다(재실행 안전). 이월 줄은 '새 연도 시작'과 같은 형식이라 2026년 장부를 따라간다.
-- 총회 예산안 탭에 보이도록 공개 연도에 2027을 더한다. 되돌리기: year='2027' 행과 public_years의 2027 제거.
CREATE TABLE IF NOT EXISTS cgma_acc_entries (id TEXT PRIMARY KEY, year TEXT NOT NULL, entry_date TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS cgma_acc_entries_year ON cgma_acc_entries(year, entry_date, seq);
CREATE TABLE IF NOT EXISTS cgma_acc_budget (id TEXT PRIMARY KEY, year TEXT NOT NULL, direction TEXT NOT NULL, name TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS cgma_acc_budget_year ON cgma_acc_budget(year, direction, sort);
CREATE TABLE IF NOT EXISTS cgma_acc_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cgma_acc_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, actor TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);

-- 1) EKODI 회계의 2026 예산 복사
INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at)
SELECT lower(substr(hex(randomblob(16)),1,8)||'-'||substr(hex(randomblob(16)),1,4)||'-4'||substr(hex(randomblob(16)),1,3)||'-a'||substr(hex(randomblob(16)),1,3)||'-'||substr(hex(randomblob(16)),1,12)),
 '2027',direction,name,CASE WHEN name='이월금' THEN '2026년 결산 잔액' ELSE basis END,budget,note,sort,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'
FROM cgma_acc_budget WHERE year='2026' AND NOT EXISTS (SELECT 1 FROM cgma_acc_budget WHERE year='2027');
-- 2) EKODI 회계에 2026 예산이 없으면 원본 2026 예산액으로 작성
INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at)
SELECT * FROM (VALUES
 ('10a18774-e2de-58d0-a974-1c4714f10439','2027','in','이월금','2026년 결산 잔액',2347412,'',1,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('83dc4bb3-7b38-5d43-ad01-55691b7a268e','2027','in','적립금','기존 적립금(신협통장)',0,'',2,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('67473a9f-006a-5c41-a93f-d65ba65728d5','2027','in','기존회비','기존회원 50명×연6만원',3000000,'',3,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('3a977c8b-446a-5ca4-8625-5c5b0377c7e1','2027','in','신규회비','신규회원 20명×연11만원',2200000,'',4,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('5ee1f0db-318f-5cf5-9af4-c89d335b4073','2027','in','후원금','축제 및 행사 찬조',500000,'',5,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('9d81b8f4-0111-50fc-8a77-1202fec709c2','2027','in','기타','예금 이자 등',0,'',6,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('3dc7dbb6-f53a-5a00-b3a3-be6f7065fba0','2027','out','회장비','회장 활동비 월 50,000원 × 12개월',0,'',7,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('aa1f313b-9b01-54c7-8ddd-6f567ae43ec0','2027','out','국장비','국장 활동비 월 50,000원 × 12개월',600000,'',8,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('0db423e4-b8da-5c5a-aeb1-719cb3c57c02','2027','out','총무비','총무 활동비 월 50,000원 × 12개월',600000,'',9,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('ac639f31-4e51-5cb0-9e61-88b5ab156096','2027','out','운영비','홈페이지, 복사용지 등 소모품',600000,'',10,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('880ddd69-cd8b-581f-9658-fb46933a9e86','2027','out','회의비','임원 회의 식대 및 다과(10회)',500000,'',11,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('8a1aa0dc-7ee7-5515-b6bd-bb3f66b4653d','2027','out','회의비','운영위원 및 전체 대상 회의 식대 및 다과',500000,'',12,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('5fdb9426-3628-5521-a385-94d5a168b433','2027','out','회의비','상반기 모임 식대 및 다과',1000000,'',13,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('2d0e557a-29c8-5b7d-b491-fa9faa00e6a1','2027','out','정기총회','하반기 모임 및 정기총회 식대 및 다과',1000000,'',14,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('32beffef-0aa2-52fa-896f-10519714442a','2027','out','공과금','(사무실용 자담치킨 임차료 및 공과금 등 )',0,'',15,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('3175c709-f744-5a55-a91d-e25b59baf404','2027','out','홍보비','현수막, 전단지 등 제작',600000,'',16,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('5f87ce95-1a38-5be9-a552-be4b1fb56336','2027','out','기념품','상반기, 하반기 겸 정기총회 기념품(연2회)',2000000,'',17,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('d1c7e386-edf8-5fda-a493-9df95ced272f','2027','out','축제비','골목축제 운영 경비/인건비',500000,'',18,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('b12b690e-84b7-56ed-a899-cf243f2e64ee','2027','out','적립금','상인 역량강화 적립금',600000,'',19,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'),
 ('46c87120-a70f-5bf0-ad5c-9b6227a658b2','2027','out','예비비','예비비',47412,'',20,1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z')
) WHERE NOT EXISTS (SELECT 1 FROM cgma_acc_budget WHERE year='2027');
-- 이월 줄('새 연도 시작'과 같은 형식): 2026년 장부 합계를 자동으로 따라간다.
INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at)
SELECT '246a063c-2e90-5ec4-9330-3fce5fe852d4','2027','2027-01-01',0,'이월','이월금','2026년 이월',COALESCE((SELECT SUM(amount) FROM cgma_acc_entries WHERE year='2026'),0),1,'system:2027-budget-from-2026','2026-12-04T13:00:00.000Z','system:2027-budget-from-2026','2026-12-04T13:00:00.000Z'
WHERE EXISTS (SELECT 1 FROM cgma_acc_budget WHERE year='2027' AND updated_by='system:2027-budget-from-2026') AND NOT EXISTS (SELECT 1 FROM cgma_acc_entries WHERE year='2027' AND kind='이월');
-- 총회 예산안 탭 공개 연도에 2027 추가(기존 공개 연도는 유지)
INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('public_years','2027','system:2027-budget-from-2026','2026-12-04T13:00:00.000Z')
ON CONFLICT(key) DO UPDATE SET value=CASE WHEN (','||value||',') LIKE '%,2027,%' THEN value WHEN value='' THEN '2027' ELSE value||',2027' END, updated_by=excluded.updated_by, updated_at=excluded.updated_at;
INSERT INTO cgma_acc_audit(action,actor,detail,created_at)
SELECT 'year-create','system:2027-budget-from-2026','{"year":"2027","source":"2026 budget (same amounts)","by":"migration 202612042200"}','2026-12-04T13:00:00.000Z'
WHERE EXISTS (SELECT 1 FROM cgma_acc_budget WHERE year='2027' AND updated_by='system:2027-budget-from-2026') AND NOT EXISTS (SELECT 1 FROM cgma_acc_audit WHERE actor='system:2027-budget-from-2026');
