-- Move the privileged implementation outside the exposed public API schema.
create schema if not exists ls_private;
revoke all on schema ls_private from public, anon;
grant usage on schema ls_private to authenticated;

create or replace function ls_private.remove_employee(p_employee_id text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  employee_data jsonb;
  employee_email text;
  linked_uid uuid;
  linked_role text;
  matching_count integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.ls_members m
    where m.user_id = auth.uid() and m.active = true and m.role = 'admin'
  ) then
    raise exception 'Accès réservé aux administrateurs de Lévis Subaru' using errcode = '42501';
  end if;
  if p_employee_id is null or length(p_employee_id) not between 1 and 300 then
    raise exception 'Identifiant employé invalide' using errcode = '22023';
  end if;
  select d.data into employee_data from public.ls_documents d
  where d.collection_name = 'employees' and d.document_id = p_employee_id for update;
  if not found then
    raise exception 'Employé introuvable ou déjà supprimé' using errcode = 'P0002';
  end if;
  employee_email := lower(nullif(btrim(employee_data->>'email'), ''));
  if coalesce(employee_data->>'uid', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    linked_uid := (employee_data->>'uid')::uuid;
    select m.role into linked_role from public.ls_members m where m.user_id = linked_uid for update;
    if not found then linked_uid := null; linked_role := null; end if;
  end if;
  if linked_uid is null and employee_email is not null then
    select count(*) into matching_count from public.ls_members m where lower(m.email) = employee_email;
    if matching_count > 1 then
      raise exception 'Plusieurs comptes correspondent à cette adresse. Corrigez l''association avant la suppression.' using errcode = '21000';
    elsif matching_count = 1 then
      select m.user_id, m.role into linked_uid, linked_role
      from public.ls_members m where lower(m.email) = employee_email for update;
    end if;
  end if;
  if linked_uid = auth.uid() then
    raise exception 'Vous ne pouvez pas supprimer votre propre accès' using errcode = '42501';
  end if;
  if linked_role = 'admin' then
    raise exception 'Un compte administrateur doit être traité séparément' using errcode = '42501';
  end if;
  if linked_uid is not null then
    update public.ls_members set active = false where user_id = linked_uid;
  end if;
  delete from public.ls_documents where collection_name = 'employees' and document_id = p_employee_id;
  return jsonb_build_object('removed', true, 'accountDeactivated', linked_uid is not null, 'authIdentityDeleted', false);
end
$function$;

revoke all on function ls_private.remove_employee(text) from public, anon, authenticated;
grant execute on function ls_private.remove_employee(text) to authenticated;

create or replace function public.ls_remove_employee(p_employee_id text)
returns jsonb language sql security invoker set search_path = ''
as $function$
  select ls_private.remove_employee(p_employee_id)
$function$;
revoke all on function public.ls_remove_employee(text) from public, anon;
grant execute on function public.ls_remove_employee(text) to authenticated;
