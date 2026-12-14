-- Only the authenticated Studio API and server-side model router may call this RPC.
create schema living_ai;
revoke all on schema living_ai from public, anon, authenticated;
create table living_ai.credentials (
 owner_id uuid references auth.users(id), provider text check(provider in ('google','openai','anthropic')),
 secret_id uuid unique not null, primary key(owner_id,provider)
);
create table living_ai.settings (
 owner_id uuid references auth.users(id), scope text, config jsonb not null,
 primary key(owner_id,scope)
);
create table living_ai.usage (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 slug text not null, feature text not null, model text not null, reader text,
 amount numeric not null check(amount>=0), settled boolean default false,
 created_at timestamptz not null default now()
);
create index usage_owner_month on living_ai.usage(owner_id,created_at);
create function public.living_ai_control(p_owner uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 scope_id text := coalesce(p_data->>'scope','');
 vendor text := p_data->>'provider';
 sid uuid;
 workspace jsonb;
 overrides jsonb;
 monthly numeric;
 book_limit numeric;
 cost numeric;
 ticket uuid;
 month_start timestamptz := date_trunc('month',now(),'UTC');
begin
 if p_owner is null then raise exception 'Owner required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 1001));
 if scope_id<>'' and not exists(select from public.living_book_books b where b.slug=scope_id and b.owner_id=p_owner)
 then raise exception 'Unknown book'; end if;
 select config into workspace from living_ai.settings where owner_id=p_owner and scope='';
 select config into overrides from living_ai.settings where owner_id=p_owner and scope=scope_id;
 if p_action='view' then
  return jsonb_build_object(
   'workspace',workspace,'settings',overrides,
   'providers',coalesce((select jsonb_agg(provider) from living_ai.credentials where owner_id=p_owner),'[]'),
   'usage',coalesce((select jsonb_agg(stats) from (
     select slug,feature,model,count(*) as requests,sum(amount) as cost,count(distinct reader) as readers
     from living_ai.usage where owner_id=p_owner and created_at>=month_start
     group by slug,feature,model order by slug,feature
   ) stats),'[]'));
 elsif p_action='save' then
  insert into living_ai.settings values(p_owner,scope_id,p_data->'config')
   on conflict(owner_id,scope) do update set config=excluded.config;
 elsif p_action in ('connect','remove') then
  select secret_id into sid from living_ai.credentials where owner_id=p_owner and provider=vendor;
  if p_action='remove' then
   if exists(select from living_ai.settings where owner_id=p_owner and config::text like '%"'||vendor||'/%')
    then raise exception 'Model in use'; end if;
   delete from living_ai.credentials where owner_id=p_owner and provider=vendor;
   delete from vault.secrets where id=sid;
  elsif sid is null then
   sid:=vault.create_secret(p_data->>'key');
   insert into living_ai.credentials values(p_owner,vendor,sid);
  else perform vault.update_secret(sid,p_data->>'key');
  end if;
 elsif p_action='routes' then
  return coalesce(workspace,'{}') || coalesce(overrides,'{}');
 elsif p_action='reserve' then
  monthly:=(workspace->>'budget')::numeric;
  book_limit:=(overrides->>'budget')::numeric;
  cost:=(p_data->>'amount')::numeric;
  if (monthly is not null and cost+(select coalesce(sum(amount),0) from living_ai.usage where owner_id=p_owner and created_at>=month_start)>monthly)
   or (book_limit is not null and cost+(select coalesce(sum(amount),0) from living_ai.usage where owner_id=p_owner and created_at>=month_start and slug=p_data->>'slug')>book_limit)
   then return '{"blocked":true}'; end if;
  if p_data->>'reader' is not null and (select count(*) from living_ai.usage where owner_id=p_owner and reader=p_data->>'reader' and created_at>now()-interval '1 minute')>=coalesce((workspace->>'rpm')::integer,20)
    then return '{"throttled":true}'; end if;
  select secret_id into sid from living_ai.credentials where owner_id=p_owner and provider=vendor;
  if vendor<>'managed' and sid is null then raise exception 'No connected key'; end if;
  insert into living_ai.usage(owner_id,slug,feature,model,reader,amount)
   values(p_owner,p_data->>'slug',p_data->>'feature',p_data->>'model',p_data->>'reader',cost) returning id into ticket;
  return jsonb_build_object('id',ticket,'key',(select decrypted_secret from vault.decrypted_secrets where id=sid));
 elsif p_action='settle' then
  update living_ai.usage set amount=(p_data->>'amount')::numeric,settled=true
   where owner_id=p_owner and id=(p_data->>'id')::uuid and not settled;
 else raise exception 'Invalid action';
 end if;
 return '{"ok":true}';
end $$;
revoke all on function public.living_ai_control(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.living_ai_control(uuid,text,jsonb) to service_role;
