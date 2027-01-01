-- 2027-01-01 EKODI 동행(소유자 승인): 참가비 없는 행사·모임 신청은 구독 이용으로 보지 않는다.
-- 무료 행사는 구독 없이도 신청할 수 있으므로, 구독권 청약철회(7일 이내·미이용) 판단에서 제외한다.
-- 참가비가 있는 행사 신청과 요청·수락·거절·메시지는 그대로 이용으로 본다. 되돌리기: 20261031120000의 같은 함수를 다시 적용.
create or replace function public.singles_subscription_withdrawal_eval(p_user uuid,p_reference text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare o public.singles_bank_orders%rowtype; g public.singles_bank_grants%rowtype; s timestamptz; used boolean;
begin
 select * into o from public.singles_bank_orders where reference=p_reference and user_id=p_user;
 if not found then return jsonb_build_object('eligible',false,'reason','order_not_found'); end if;
 if o.plan_code not like 'sub\_%' then return jsonb_build_object('eligible',false,'reason','not_subscription'); end if;
 if o.status<>'verified' or o.verified_at is null then return jsonb_build_object('eligible',false,'reason','not_paid'); end if;
 if exists(select 1 from public.singles_order_refunds where reference=o.reference) then
  return jsonb_build_object('eligible',false,'reason','already_requested'); end if;
 if now()>o.verified_at+interval '7 days' then return jsonb_build_object('eligible',false,'reason','withdrawal_period_over'); end if;
 select * into g from public.singles_bank_grants where user_id=p_user and plan_code='subscription';
 if not found or g.last_order_reference<>o.reference then
  return jsonb_build_object('eligible',false,'reason','newer_subscription_exists'); end if;
 if g.expires_at<=now() then return jsonb_build_object('eligible',false,'reason','subscription_period_ended'); end if;
 s:=greatest(o.verified_at,g.expires_at-make_interval(days=>o.duration_days));
 used:=exists(select 1 from public.singles_paid_requests where requester_id=p_user and created_at>=s)
  or exists(select 1 from public.singles_paid_requests where responder_id=p_user and decided_at>=s
            and status in ('accepted','declined','awaiting_payment','connected','lapsed'))
  or exists(select 1 from public.singles_messages where sender_id=p_user and created_at>=s)
  or exists(select 1 from public.singles_event_rsvps where user_id=p_user and created_at>=s and fee_krw>0);
 if used then return jsonb_build_object('eligible',false,'reason','already_used'); end if;
 return jsonb_build_object('eligible',true,'reason','eligible','amount_krw',o.amount_krw,
  'duration_days',o.duration_days,'deadline',o.verified_at+interval '7 days');
end $$;
revoke all on function public.singles_subscription_withdrawal_eval(uuid,text) from public;
revoke all on function public.singles_subscription_withdrawal_eval(uuid,text) from anon;
revoke all on function public.singles_subscription_withdrawal_eval(uuid,text) from authenticated;
grant execute on function public.singles_subscription_withdrawal_eval(uuid,text) to service_role;
