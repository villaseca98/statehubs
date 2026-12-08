begin;
-- The edge function writes as service role; here the test superuser stands in for it.
insert into public.crm_tour_events(app_id,record_id,kind,session,room,seconds) values
 ('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','view','sessionAAA1',null,null),
 ('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','time','sessionAAA1','salon',42),
 ('22222222-2222-4222-8222-222222222222','44444444-4444-4444-8444-444444444444','view','sessionBBB1',null,null);
do $$ begin
 begin
  insert into public.crm_tour_events(app_id,record_id,kind,session) values('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','hack','sessionAAA1');
  raise exception 'Bad kind accepted';
 exception when check_violation then null; end;
 begin
  insert into public.crm_tour_events(app_id,record_id,kind,session,seconds) values('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','time','x',5);
  raise exception 'Bad session accepted';
 exception when check_violation then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $$ begin
 if (select count(*) from public.crm_tour_events)<>2 then raise exception 'Agency A should see exactly its 2 events'; end if;
 begin
  insert into public.crm_tour_events(app_id,record_id,kind,session) values('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','booking','sessionAAA2');
  raise exception 'Client forged an event';
 exception when insufficient_privilege then null; end;
 begin
  delete from public.crm_tour_events;
  raise exception 'Client deleted events';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 if exists(select 1 from public.crm_tour_events where record_id='33333333-3333-4333-8333-333333333333') then raise exception 'Tour events leak across tenants'; end if;
 if (select count(*) from public.crm_tour_events)<>1 then raise exception 'Agency B should see its own event'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform 1 from public.crm_tour_events;
  raise exception 'Anonymous read events';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
