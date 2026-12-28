-- Only the Montréal roster is affected. Blank addresses are allowed.
create unique index gc_montreal_employee_email_unique on public.gc_documents(lower(btrim(data->>'email')))
 where dealership_id='montreal-mitsubishi' and collection_name='employees' and nullif(btrim(data->>'email'),'') is not null;

CREATE OR REPLACE FUNCTION public.gc_mtl_mail_roster(p_actor uuid, p_employee text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('email',lower(btrim(d.data->>'email')), 'name', d.data->>'name',
  'department',d.data->>'department','uid',u.id,'confirmed',u.email_confirmed_at is not null,
  'membershipActive',m.active,'linkedUid',nullif(d.data->>'uid',''),
  'canResend',coalesce(m.active and u.id::text=d.data->>'uid'
    and u.invited_at is not null and u.email_confirmed_at is null
    and coalesce(u.encrypted_password,'')='' and u.last_sign_in_at is null
    and exists(select 1 from public.gc_memberships actor where actor.user_id=p_actor
     and actor.dealership_id='montreal-mitsubishi' and actor.active and actor.role='admin'),false))
 from public.gc_documents d
 left join auth.users u on lower(u.email)=lower(btrim(d.data->>'email')) and u.deleted_at is null
 left join public.gc_memberships m on m.user_id=u.id and m.dealership_id='montreal-mitsubishi'
 where d.dealership_id='montreal-mitsubishi' and d.collection_name='employees' and d.document_id=p_employee
 and (u.id is null or coalesce(u.banned_until,'-infinity')<=now())
 and gc_private.can_manage_montreal_operations(p_actor)
 and (coalesce(d.data->>'accessRole','')<>'dg' or (d.data->>'department'='direction' and exists(select 1 from public.gc_memberships actor where actor.user_id=p_actor and actor.dealership_id='montreal-mitsubishi' and actor.active and actor.role='admin')))
 and not exists(select 1 from public.gc_documents other where other.dealership_id=d.dealership_id
 and other.collection_name='employees' and other.document_id<>d.document_id
 and lower(btrim(other.data->>'email'))=lower(btrim(d.data->>'email')))
$function$;

CREATE OR REPLACE FUNCTION public.gc_mtl_mail_claim(p_key text, p_actor uuid, p_recipient uuid, p_category text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_actor is not null then
  if not gc_private.can_manage_montreal_operations(p_actor) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('montreal-mail/'||p_actor::text,0));
  if (select count(*) from gc_private.montreal_mail_attempts where actor=p_actor and created_at>now()-interval '1 day') >= 30 then return false; end if;
 end if;
 -- Serialize across admins. A fresh request ID cannot bypass the recipient cooldown.
 if p_category='invitation' and p_key like 'invite/%/%' then
  if p_actor is null or p_recipient is null or p_key !~ '^invite/[a-f0-9]{64}/[a-f0-9-]{36}$' then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('montreal-invite/'||p_recipient::text,0));
  if exists(select 1 from gc_private.montreal_mail_attempts a
    where a.category='invitation' and (a.recipient=p_recipient or a.event_key=left(p_key,71))
    and greatest(a.created_at,a.finished_at)>now()-interval '5 minutes') then return false; end if;
  insert into gc_private.montreal_mail_attempts(event_key,actor,recipient,category)
   values(p_key,p_actor,p_recipient,p_category) on conflict do nothing;
  return found;
 end if;
 insert into gc_private.montreal_mail_attempts(event_key,actor,recipient,category)
 values(p_key,p_actor,p_recipient,p_category) on conflict(event_key) do update set
   status='claimed',finished_at=null,created_at=now()
 where p_actor is not null and gc_private.montreal_mail_attempts.actor=p_actor
 and gc_private.montreal_mail_attempts.status='failed' and gc_private.montreal_mail_attempts.finished_at<now()-interval '5 minutes';
 return found;
end $function$;

CREATE OR REPLACE FUNCTION gc_private.employee_access_status(p_dealership text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.gc_memberships m where m.dealership_id=p_dealership and m.user_id=auth.uid() and m.active and m.role='admin')
  or (p_dealership='levis-subaru' and not exists(select 1 from public.gc_memberships m where m.dealership_id=p_dealership and m.user_id=auth.uid()) and exists(select 1 from public.ls_members l where l.user_id=auth.uid() and l.active and l.role='admin'))
 ) then raise exception 'Accès administrateur requis' using errcode='42501'; end if;
 with roster as (
  select document_id,data from public.gc_documents where p_dealership<>'levis-subaru' and dealership_id=p_dealership and collection_name='employees'
  union all select document_id,data from public.ls_documents where p_dealership='levis-subaru' and collection_name='employees'
 ), members as (
  select user_id,role,active from public.gc_memberships where dealership_id=p_dealership
  union all select l.user_id,case l.role when 'employe' then 'employee' when 'directeur' then 'director' else l.role end,l.active from public.ls_members l where p_dealership='levis-subaru' and not exists(select 1 from public.gc_memberships m where m.dealership_id=p_dealership and m.user_id=l.user_id)
 )
 select coalesce(jsonb_agg(jsonb_build_object('employeeId',r.document_id,'uid',m.user_id,'role',m.role,'active',m.active,'accountExists',u.id is not null,'confirmed',u.email_confirmed_at is not null,'passwordSet',coalesce(u.encrypted_password,'')<>'','lastSignInAt',u.last_sign_in_at,'canResend',coalesce(p_dealership='montreal-mitsubishi' and m.active
  and u.invited_at is not null and u.email_confirmed_at is null and coalesce(u.encrypted_password,'')=''
  and u.last_sign_in_at is null and coalesce(u.banned_until,'-infinity')<=now()
  and lower(u.email)=lower(btrim(r.data->>'email')),false),'mailStatus',case when p_dealership='montreal-mitsubishi' then a.status when p_dealership='levis-subaru' and r.data->>'invitationStatus'='sent' and u.invited_at is not null then 'recorded' else null end,'mailAt',case when p_dealership='montreal-mitsubishi' then a.finished_at else null end,'invitedAt',u.invited_at,'linked',nullif(r.data->>'uid','') is not null,'blocked',coalesce(u.banned_until>now(),false)) order by r.document_id),'[]'::jsonb) into result
 from roster r left join members m on m.user_id::text=r.data->>'uid'
 left join auth.users u on u.id=m.user_id and u.deleted_at is null
 left join lateral (
  select t.status,t.finished_at from gc_private.montreal_mail_attempts t
  where p_dealership='montreal-mitsubishi' and t.category='invitation'
   and left(t.event_key,71)='invite/'||encode(sha256(convert_to('['||to_json(r.document_id)::text||','||to_json(lower(btrim(r.data->>'email')))::text||']','UTF8')),'hex')
  order by t.created_at desc limit 1
 ) a on true;
 return result;
end $function$;

revoke all on function public.gc_mtl_mail_roster(uuid,text), public.gc_mtl_mail_claim(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.gc_mtl_mail_roster(uuid,text), public.gc_mtl_mail_claim(text,uuid,uuid,text) to service_role;
