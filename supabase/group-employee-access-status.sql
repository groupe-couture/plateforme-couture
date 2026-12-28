-- Account status is based on auth evidence, never on an editable roster flag alone.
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

revoke all on function gc_private.employee_access_status(text) from public,anon,authenticated;
grant usage on schema gc_private to authenticated;
grant execute on function gc_private.employee_access_status(text) to authenticated;
create or replace function public.gc_employee_access_status(p_dealership text)
returns jsonb language sql stable security invoker set search_path='' as $$ select gc_private.employee_access_status(p_dealership) $$;
revoke all on function public.gc_employee_access_status(text) from public,anon,authenticated;
grant execute on function public.gc_employee_access_status(text) to authenticated;
