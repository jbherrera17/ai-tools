-- Additive Living Book publishing schema. Application routes verify the configured Google owner.
create table public.living_book_books (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), title text not null, author text not null, year text not null,
 draft jsonb, draft_version integer not null default 0, published_revision_id uuid,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index living_book_owner on public.living_book_books(owner_id);
create table public.living_book_sources (
 id uuid primary key default gen_random_uuid(),book_id uuid not null unique references public.living_book_books(id) on delete cascade,
 owner_id uuid not null references auth.users(id),object_path text not null unique,filename text not null,bytes bigint not null check(bytes between 1 and 20971520),
 sha256 text,pages jsonb,page_count integer,created_at timestamptz not null default now()
);
create table public.living_book_jobs (
 id uuid primary key default gen_random_uuid(),book_id uuid not null unique references public.living_book_books(id) on delete cascade,
 owner_id uuid not null references auth.users(id),stage text not null default 'uploaded' check(stage in('uploaded','outline','sessions','ready','failed')),
 outline jsonb,outline_reviewed boolean not null default false,cursor integer not null default 0,error text,lease_token uuid,lease_until timestamptz,updated_at timestamptz not null default now()
);
create table public.living_book_revisions (
 id uuid primary key default gen_random_uuid(),book_id uuid not null references public.living_book_books(id),owner_id uuid not null references auth.users(id),
 version integer not null check(version>0),document jsonb not null,created_at timestamptz not null default now(),unique(book_id,version)
);
alter table public.living_book_books add constraint living_book_published_revision foreign key(published_revision_id) references public.living_book_revisions(id);
create index living_book_revision_book on public.living_book_revisions(book_id);
create index living_book_source_owner on public.living_book_sources(owner_id);
create index living_book_job_owner on public.living_book_jobs(owner_id);
create index living_book_revision_owner on public.living_book_revisions(owner_id);
-- No direct client grants. Private source, jobs and drafts are accessible only through authenticated owner APIs.
alter table public.living_book_books enable row level security;
alter table public.living_book_sources enable row level security;
alter table public.living_book_jobs enable row level security;
alter table public.living_book_revisions enable row level security;
revoke all on public.living_book_books,public.living_book_sources,public.living_book_jobs,public.living_book_revisions from public,anon,authenticated;
grant select,insert,update,delete on public.living_book_books,public.living_book_sources,public.living_book_jobs,public.living_book_revisions to service_role;
-- One atomic immutable edition publication; a stale draft cannot overwrite a newer draft.
create function public.living_book_publish(p_book uuid,p_owner uuid,p_expected integer,p_document jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare b public.living_book_books; r uuid; v integer;
begin
 select * into b from public.living_book_books where id=p_book and owner_id=p_owner for update;
 if not found or b.draft_version<>p_expected then raise exception 'Draft changed. Reload before publishing.'; end if;
 if p_document is distinct from b.draft or p_document->>'id'<>b.slug then raise exception 'Publish the current saved draft.';end if;
 if not exists(select 1 from public.living_book_jobs where book_id=p_book and stage='ready' and (lease_until is null or lease_until<=now())) then raise exception 'Complete the build before publishing.';end if;
 select coalesce(max(version),0)+1 into v from public.living_book_revisions where book_id=p_book;
 insert into public.living_book_revisions(book_id,owner_id,version,document) values(p_book,p_owner,v,jsonb_set(p_document,'{version}',to_jsonb(v))) returning id into r;
 update public.living_book_books set published_revision_id=r,updated_at=now() where id=p_book;
 return r;
end;$$;
revoke execute on function public.living_book_publish(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.living_book_publish(uuid,uuid,integer,jsonb) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('living-book-sources','living-book-sources',false,20971520,array['application/pdf']);
