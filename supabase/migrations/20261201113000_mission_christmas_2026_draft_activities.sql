-- EKODI #10593: first development candidate, existing canonical activity ledger only.
-- Draft/private/registration closed. No live publication, applicant records, new table,
-- cross-tenant grant, legacy activity overwrite, or deployment authorization.
-- An authorized release must verify current module contract, registration and capacity,
-- compatible public projection/legacy adapter, and public routes before opening registration.
do $migration$
declare
  mission_tenant uuid;
  seed jsonb := $seed$
[
  {
    "activity_key": "261225-christmas-worship",
    "title": "2026년 에코디 성탄기념예배",
    "summary": "성탄의 기쁨을 함께 예배합니다.",
    "starts_at": "2026-12-25T11:00:00+09:00",
    "ends_at": null,
    "venue": "에코디교회",
    "capacity": null,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "worship",
      "fee_krw": 0,
      "venue_tentative": false
    }
  },
  {
    "activity_key": "261225-christmas-open-table",
    "title": "2026년 에코디 성탄 식탁나눔",
    "summary": "함께 식사하고 서로의 이야기를 나누는 성탄의 열린 식탁. 함께해 주실 교회, 기관, 단체와 지역 공동체를 환영합니다.",
    "starts_at": "2026-12-25T15:00:00+09:00",
    "ends_at": "2026-12-25T17:00:00+09:00",
    "venue": "비비큐 무안청계점(예정, 변동 가능)",
    "capacity": 50,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "open_table",
      "fee_krw": 0,
      "venue_tentative": true
    }
  },
  {
    "activity_key": "261218-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 18일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-18T10:00:00+09:00",
    "ends_at": "2026-12-18T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261218-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 18일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-18T14:00:00+09:00",
    "ends_at": "2026-12-18T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261219-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 19일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-19T10:00:00+09:00",
    "ends_at": "2026-12-19T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261219-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 19일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-19T14:00:00+09:00",
    "ends_at": "2026-12-19T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261220-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 20일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-20T10:00:00+09:00",
    "ends_at": "2026-12-20T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261220-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 20일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-20T14:00:00+09:00",
    "ends_at": "2026-12-20T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261221-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 21일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-21T10:00:00+09:00",
    "ends_at": "2026-12-21T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261221-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 21일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-21T14:00:00+09:00",
    "ends_at": "2026-12-21T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261222-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 22일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-22T10:00:00+09:00",
    "ends_at": "2026-12-22T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261222-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 22일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-22T14:00:00+09:00",
    "ends_at": "2026-12-22T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261223-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 23일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-23T10:00:00+09:00",
    "ends_at": "2026-12-23T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261223-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 23일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-23T14:00:00+09:00",
    "ends_at": "2026-12-23T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261224-christmas-outreach-am",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 24일 오전",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-24T10:00:00+09:00",
    "ends_at": "2026-12-24T12:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "am",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  },
  {
    "activity_key": "261224-christmas-outreach-pm",
    "title": "2026년 성탄 거리 초대장 나눔 · 12월 24일 오후",
    "summary": "캐릭터 인형탈, 성탄 카드 초대장 나눔, 통역·안내와 안전 동행. 실제 활동은 2명 이상으로 진행합니다.",
    "starts_at": "2026-12-24T14:00:00+09:00",
    "ends_at": "2026-12-24T16:00:00+09:00",
    "venue": "목포대학교 후문 상권 및 청계면 일대(예정)",
    "capacity": 5,
    "metadata": {
      "series_key": "2026-christmas",
      "session_kind": "outreach",
      "slot": "pm",
      "fee_krw": 0,
      "venue_tentative": true,
      "minimum_team_size": 2
    }
  }
]
$seed$::jsonb;
begin
  select id into strict mission_tenant from public.tenants where slug='ekodimission';
  if jsonb_array_length(seed) <> 16 then
    raise exception 'CHRISTMAS_ACTIVITY_SEED_COUNT_MISMATCH';
  end if;
  insert into public.activities (
    workspace_tenant_id, activity_key, activity_type, title, summary,
    starts_at, ends_at, venue, capacity, status, visibility, registration_open, metadata
  )
  select mission_tenant, r.activity_key, 'event', r.title, r.summary,
    r.starts_at, r.ends_at, r.venue, r.capacity, 'draft', 'private', false, r.metadata
  from jsonb_to_recordset(seed) as r(
    activity_key text, title text, summary text, starts_at timestamptz, ends_at timestamptz,
    venue text, capacity integer, metadata jsonb
  )
  on conflict (workspace_tenant_id, activity_key) do nothing;
  -- Existing rows are never silently overwritten; unexpected key collisions fail the migration.
  if exists (
    select 1 from jsonb_to_recordset(seed) as r(activity_key text)
    join public.activities a on a.workspace_tenant_id=mission_tenant and a.activity_key=r.activity_key
    where a.metadata->>'series_key' is distinct from '2026-christmas'
  ) then
    raise exception 'CHRISTMAS_ACTIVITY_KEY_COLLISION';
  end if;
end;
$migration$;
