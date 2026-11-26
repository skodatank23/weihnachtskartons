-- Weihnachtskartons: Datenbank einrichten
-- In Supabase: links "SQL Editor" öffnen, diesen ganzen Text einfügen, unten die
-- E-Mail-Adressen anpassen und auf "Run" klicken. Mehrfaches Ausführen schadet nicht.

-- 1) Wer darf rein? Nur diese E-Mail-Adressen (eure Familie).
create table if not exists public.family (email text primary key);

insert into public.family (email) values
  ('DEINE-EMAIL@example.com'),
  ('EMAIL-DEINER-FRAU@example.com'),
  ('EMAIL-DEINER-TOCHTER@example.com')
on conflict do nothing;

create or replace function public.is_family() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.family where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- 2) Kartons und Gegenstände
create table if not exists public.boxes (
  id uuid primary key default gen_random_uuid(),
  number text not null check (length(number) between 1 and 20),
  title text not null default '',
  location text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists boxes_number_unique on public.boxes (lower(number));

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.boxes(id) on delete cascade,
  name text not null default '',
  note text not null default '',
  qty int not null default 1 check (qty between 1 and 9999),
  photos text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists items_box_id on public.items (box_id);

-- 3) Zugriff: nur eingeloggte Familienmitglieder. Alle anderen sehen nichts.
alter table public.family enable row level security;   -- ohne Regel: über die App nicht lesbar
alter table public.boxes  enable row level security;
alter table public.items  enable row level security;

drop policy if exists "nur familie" on public.boxes;
create policy "nur familie" on public.boxes for all to authenticated using (public.is_family()) with check (public.is_family());
drop policy if exists "nur familie" on public.items;
create policy "nur familie" on public.items for all to authenticated using (public.is_family()) with check (public.is_family());

revoke all on public.boxes, public.items, public.family from anon;
grant select, insert, update, delete on public.boxes, public.items to authenticated;

-- 4) Fotos: privater Speicher, ebenfalls nur für die Familie
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg'])
on conflict (id) do update set public = false;

drop policy if exists "fotos lesen" on storage.objects;
drop policy if exists "fotos hochladen" on storage.objects;
drop policy if exists "fotos aendern" on storage.objects;
drop policy if exists "fotos loeschen" on storage.objects;
create policy "fotos lesen"     on storage.objects for select to authenticated using (bucket_id = 'photos' and public.is_family());
create policy "fotos hochladen" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and public.is_family());
create policy "fotos aendern"   on storage.objects for update to authenticated using (bucket_id = 'photos' and public.is_family());
create policy "fotos loeschen"  on storage.objects for delete to authenticated using (bucket_id = 'photos' and public.is_family());

-- 5) Kurzer Lebenszeichen-Aufruf, damit das kostenlose Projekt nicht einschläft (siehe .github/workflows)
create or replace function public.ping() returns text language sql stable as $$ select 'ok'::text $$;
grant execute on function public.ping() to anon;

-- =====================================================================
-- 6) VORRAT (Vorratskammer mit EAN-Scan und MHD)
-- Dieser Abschnitt kann auch einzeln ausgeführt werden (markieren und "Run"),
-- wenn die Teile 1 bis 5 schon einmal gelaufen sind. Mehrfaches Ausführen schadet nicht.
-- =====================================================================
create table if not exists public.pantry_products (
  ean text primary key check (length(ean) between 1 and 64),   -- Barcode, oder "ohne-..." für Sachen ohne Code
  name text not null default '',
  brand text not null default '',
  quantity text not null default '',          -- Füllmenge, z. B. "500 g"
  image_url text not null default '',         -- Bild von Open Food Facts
  photo text not null default '',             -- eigenes Foto im Speicher "photos"
  created_at timestamptz not null default now()
);

create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  ean text not null references public.pantry_products(ean) on delete cascade on update cascade,
  best_before date,
  qty int not null default 1 check (qty between 1 and 9999),
  location text not null default 'Vorratskammer' check (location in ('Vorratskammer', 'Kühlschrank', 'Gefriertruhe')),
  created_at timestamptz not null default now()
);
create index if not exists pantry_items_ean on public.pantry_items (ean);
create index if not exists pantry_items_best_before on public.pantry_items (best_before);

alter table public.pantry_products enable row level security;
alter table public.pantry_items    enable row level security;
drop policy if exists "nur familie" on public.pantry_products;
create policy "nur familie" on public.pantry_products for all to authenticated using (public.is_family()) with check (public.is_family());
drop policy if exists "nur familie" on public.pantry_items;
create policy "nur familie" on public.pantry_items for all to authenticated using (public.is_family()) with check (public.is_family());
revoke all on public.pantry_products, public.pantry_items from anon;
grant select, insert, update, delete on public.pantry_products, public.pantry_items to authenticated;
