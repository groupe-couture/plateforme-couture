-- Also revoke a Montreal membership found by the employee email if the roster row has no UID yet.
create or replace function gc_private.remove_montreal_employee(p_employee_id text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare employee_data jsonb; linked_uid uuid; linked_role text;
begin
 if auth.uid() is null or not gc_private.can_manage_montreal_operations(auth.uid()) then
  raise exception 'Accès réservé aux responsables des réglages de Montréal Mitsubishi' using errcode='42501';
 end if;
 if p_employee_id is null or length(p_employee_id) not between 1 and 300 then
  raise exception 'Identifiant employé invalide' using errcode='22023';
 end if;
 select d.data into employee_data from public.gc_documents d
 where d.dealership_id='montreal-mitsubishi' and d.collection_name='employees'
  and d.document_id=p_employee_id for update;
 if not found then raise exception 'Employé introuvable ou déjà supprimé' using errcode='P0002'; end if;
 linked_uid:=nullif(employee_data->>'uid','')::uuid;
 if linked_uid is null then
  select u.id into linked_uid from auth.users u
  join public.gc_memberships m on m.user_id=u.id
  where lower(u.email)=lower(btrim(employee_data->>'email')) and u.deleted_at is null
   and m.dealership_id='montreal-mitsubishi' and m.active limit 1;
 end if;
 if linked_uid is not null then
  if linked_uid=auth.uid() then raise exception 'Vous ne pouvez pas supprimer votre propre accès' using errcode='42501'; end if;
  select m.role into linked_role from public.gc_memberships m
  where m.user_id=linked_uid and m.dealership_id='montreal-mitsubishi' for update;
  if linked_role in ('dg','director') then raise exception 'Un accès de direction doit être traité séparément' using errcode='42501'; end if;
  update public.gc_memberships set active=false where user_id=linked_uid and dealership_id='montreal-mitsubishi';
  delete from gc_private.montreal_operations_access where user_id=linked_uid;
 end if;
 delete from public.gc_documents where dealership_id='montreal-mitsubishi'
  and collection_name='employees' and document_id=p_employee_id;
 return jsonb_build_object('removed',true,'accountDeactivated',linked_uid is not null);
end $function$;
