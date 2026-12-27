-- Permission scenario: two members, each sees and changes only their own reading record.
\set ON_ERROR_STOP on
set role authenticated;
select set_config('test.uid','11111111-1111-1111-1111-111111111111',false);
insert into public.bible_reading_progress(plan_id,reading_date,column_id) values ('mccheyne','2027-01-01','family-1'),('mccheyne','2027-01-01','secret-2');
insert into public.bible_reading_settings(mode,start_year,timezone) values ('two-year',2027,'America/Los_Angeles');
update public.bible_reading_settings set mode='one-year';
select set_config('test.uid','22222222-2222-2222-2222-222222222222',false);
select 'B_SEES_' || count(*) from public.bible_reading_progress;
delete from public.bible_reading_progress;
update public.bible_reading_settings set mode='two-year';
select set_config('test.uid','11111111-1111-1111-1111-111111111111',false);
select 'A_SEES_' || count(*) from public.bible_reading_progress;
select 'A_MODE_' || mode from public.bible_reading_settings;
delete from public.bible_reading_progress where column_id='secret-2';
select 'A_AFTER_DELETE_' || count(*) from public.bible_reading_progress;
reset role;
