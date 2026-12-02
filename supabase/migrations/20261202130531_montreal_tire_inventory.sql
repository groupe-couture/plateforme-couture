create table public.gc_montreal_tires (
 id uuid primary key default gen_random_uuid(),
 stock text not null default '' check(length(stock)<=80),
 mounting text not null check(mounting in ('mags','rim','seul')),
 brand text not null check(length(btrim(brand)) between 1 and 100),
 width integer not null check(width between 100 and 500),
 aspect integer not null check(aspect between 15 and 100),
 rim numeric(4,1) not null check(rim between 10 and 30),
 front_right numeric(4,1) check(front_right between 0 and 32),
 front_left numeric(4,1) check(front_left between 0 and 32),
 rear_right numeric(4,1) check(rear_right between 0 and 32),
 rear_left numeric(4,1) check(rear_left between 0 and 32),
 season text not null check(season in ('ete','hiver','quatre','inconnue')),
 location text not null default '' check(length(location)<=100),
 notes text not null default '' check(length(notes)<=1000),
 status text not null default 'available' check(status in ('available','reserved','out')),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.gc_montreal_tires enable row level security;
revoke all on public.gc_montreal_tires from public,anon,authenticated;
grant select,insert,update on public.gc_montreal_tires to authenticated;
create policy montreal_tires_read on public.gc_montreal_tires for select to authenticated using (exists(select 1 from public.gc_memberships m where m.user_id=(select auth.uid()) and m.active and m.dealership_id='montreal-mitsubishi'));
create policy montreal_tires_insert on public.gc_montreal_tires for insert to authenticated with check (exists(select 1 from public.gc_memberships m where m.user_id=(select auth.uid()) and m.active and m.dealership_id='montreal-mitsubishi'));
create policy montreal_tires_update on public.gc_montreal_tires for update to authenticated using (exists(select 1 from public.gc_memberships m where m.user_id=(select auth.uid()) and m.active and m.dealership_id='montreal-mitsubishi')) with check (exists(select 1 from public.gc_memberships m where m.user_id=(select auth.uid()) and m.active and m.dealership_id='montreal-mitsubishi'));
create function gc_private.montreal_tire_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.revision:=1;new.created_at:=now(); else new.id:=old.id;new.created_at:=old.created_at;new.revision:=old.revision+1;end if;
 new.updated_at:=now();return new;
end $$;
revoke all on function gc_private.montreal_tire_revision() from public,anon,authenticated;
create trigger montreal_tire_revision before insert or update on public.gc_montreal_tires for each row execute function gc_private.montreal_tire_revision();
create index montreal_tires_search on public.gc_montreal_tires(status,width,aspect,rim);
