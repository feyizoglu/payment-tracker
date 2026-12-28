-- Run this in your Supabase SQL Editor

-- Users table
create table if not exists users (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  name text,
  avatar_url text,
  created_at timestamptz default now()
);

-- Teams table
create table if not exists teams (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  created_by uuid references users(id) on delete cascade,
  created_at timestamptz default now()
);

-- Team members table
create table if not exists team_members (
  team_id uuid references teams(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  role text default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz default now(),
  primary key (team_id, user_id)
);

-- Payments table
create table if not exists payments (
  id uuid default gen_random_uuid() primary key,
  team_id uuid references teams(id) on delete cascade,
  user_id uuid references users(id) on delete cascade not null,
  name text not null,
  amount numeric(12,2) not null,
  start_date date not null,
  day_of_month integer not null check (day_of_month between 1 and 31),
  total_installments integer not null check (total_installments > 0),
  paid_installments integer default 0 check (paid_installments >= 0),
  created_at timestamptz default now()
);

-- Assets table (economy page)
create table if not exists assets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references users(id) on delete cascade not null,
  team_id uuid references teams(id) on delete cascade,
  bank_name text not null,
  currency text not null check (currency in ('USD', 'EUR', 'GBP', 'TRY', 'BILEZIK', 'GRAM_ALTIN', 'CEYREK_ALTIN', 'YARIM_ALTIN', 'TAM_ALTIN')),
  amount numeric(20, 4) not null check (amount >= 0),
  created_at timestamptz default now()
);

-- color column for users (added after initial schema)
alter table users add column if not exists color text;

-- Emails are stored lowercase, so unique(email) is case-insensitive.
-- Apply only after the code that lowercases emails is live.
do $$ begin
  alter table users add constraint users_email_lowercase check (email = lower(email));
exception when duplicate_object then null;
end $$;

-- currency column for payments (added after initial schema)
alter table payments add column if not exists currency text not null default 'TRY';

-- Recurring payments (monthly reminders, separate from installment payments)
create table if not exists recurring_payments (
  id uuid default gen_random_uuid() primary key,
  team_id uuid references teams(id) on delete cascade,
  user_id uuid references users(id) on delete cascade not null,
  name text not null,
  currency text not null default 'TRY',
  day_of_month integer not null check (day_of_month between 1 and 31),
  start_month date not null,
  end_month date,
  created_at timestamptz default now()
);

-- Per-month amount/paid state for a recurring payment
create table if not exists recurring_entries (
  id uuid default gen_random_uuid() primary key,
  recurring_id uuid references recurring_payments(id) on delete cascade not null,
  period date not null,
  amount numeric(12,2),
  is_paid boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz default now(),
  unique (recurring_id, period)
);
-- multi-currency amount lines: [{"currency":"USD","amount":100}, ...] (takes precedence over `amount`)
alter table recurring_entries add column if not exists amounts jsonb;

-- Per-installment overrides for installment payments (specific date/amount)
create table if not exists payment_overrides (
  id uuid default gen_random_uuid() primary key,
  payment_id uuid references payments(id) on delete cascade not null,
  installment_index integer not null check (installment_index >= 0),
  due_date date,
  amount numeric(12,2),
  created_at timestamptz default now(),
  unique (payment_id, installment_index)
);
-- multi-currency override lines: [{"currency":"USD","amount":100}, ...] (takes precedence over `amount`)
alter table payment_overrides add column if not exists amounts jsonb;

-- due_date column for recurring entries (per-month date override; added after initial schema)
alter table recurring_entries add column if not exists due_date date;

-- Forward-effective day-of-month changes for a recurring series (applied from a given
-- month onward). Array of {"from":"yyyy-MM-01","day":N}; the latest change with from<=period
-- wins, else the base day_of_month. Lets "change the day for this and following months"
-- keep a single series row without rewriting history.
alter table recurring_payments add column if not exists day_changes jsonb;

-- Row level security is on for every table, with no policies: only the server's service-role
-- client may touch them, never the public anon key.
alter table users enable row level security;
alter table teams enable row level security;
alter table team_members enable row level security;
alter table payments enable row level security;
alter table assets enable row level security;
alter table payment_overrides enable row level security;
alter table recurring_payments enable row level security;
alter table recurring_entries enable row level security;

-- Mobile push notification device tokens
create table if not exists devices (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references users(id) on delete cascade,
  expo_push_token text unique not null,
  platform text not null default 'android',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table devices enable row level security;

-- Shared event expense splitting. RLS on with no policies: only the server's
-- service-role client may touch these tables, never the public anon key.
create table if not exists events (
  id uuid default gen_random_uuid() primary key,
  name text not null check (length(trim(name)) > 0),
  event_date date,
  created_by uuid not null references users(id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz default now()
);

create table if not exists event_participants (
  id uuid default gen_random_uuid() primary key,
  event_id uuid not null references events(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  display_name text,
  created_at timestamptz default now(),
  check ((user_id is null) <> (display_name is null)),
  check (display_name is null or length(trim(display_name)) > 0)
);
create unique index if not exists event_participants_event_user
  on event_participants (event_id, user_id) where user_id is not null;

create table if not exists event_expenses (
  id uuid default gen_random_uuid() primary key,
  event_id uuid not null references events(id) on delete cascade,
  description text not null check (length(trim(description)) > 0),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('TRY', 'USD', 'EUR', 'GBP')),
  paid_by uuid not null references event_participants(id) deferrable initially deferred,
  spent_on date not null default current_date,
  created_by uuid not null references users(id),
  created_at timestamptz default now()
);

create table if not exists event_expense_shares (
  expense_id uuid not null references event_expenses(id) on delete cascade,
  participant_id uuid not null references event_participants(id) deferrable initially deferred,
  amount_minor bigint not null check (amount_minor >= 0),
  primary key (expense_id, participant_id)
);

create table if not exists event_settlements (
  id uuid default gen_random_uuid() primary key,
  event_id uuid not null references events(id) on delete cascade,
  from_participant uuid not null references event_participants(id) deferrable initially deferred,
  to_participant uuid not null references event_participants(id) deferrable initially deferred,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null check (currency in ('TRY', 'USD', 'EUR', 'GBP')),
  created_by uuid not null references users(id),
  created_at timestamptz default now(),
  check (from_participant <> to_participant)
);

alter table events enable row level security;
alter table event_participants enable row level security;
alter table event_expenses enable row level security;
alter table event_expense_shares enable row level security;
alter table event_settlements enable row level security;

-- Atomic expense writes: the expense row and its shares change in one transaction.
-- Service role only; the route validates the payer and shares against the event.
create or replace function event_expense_insert(
  p_event_id uuid,
  p_created_by uuid,
  p_description text,
  p_amount_minor bigint,
  p_currency text,
  p_paid_by uuid,
  p_spent_on date,
  p_shares jsonb
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into event_expenses (event_id, created_by, description, amount_minor, currency, paid_by, spent_on)
  values (p_event_id, p_created_by, p_description, p_amount_minor, p_currency, p_paid_by, p_spent_on)
  returning id into v_id;
  insert into event_expense_shares (participant_id, amount_minor, expense_id)
  select s.participant_id, s.amount_minor, v_id
  from jsonb_to_recordset(p_shares) as s(participant_id uuid, amount_minor bigint);
  return v_id;
end;
$$;

create or replace function event_expense_replace(
  p_expense_id uuid,
  p_description text,
  p_amount_minor bigint,
  p_currency text,
  p_paid_by uuid,
  p_spent_on date,
  p_shares jsonb
) returns void
language plpgsql
set search_path = public
as $$
begin
  update event_expenses
  set description = p_description,
      amount_minor = p_amount_minor,
      currency = p_currency,
      paid_by = p_paid_by,
      spent_on = p_spent_on
  where id = p_expense_id;
  if not found then
    raise exception 'Expense % not found', p_expense_id using errcode = 'P0002';
  end if;
  delete from event_expense_shares where expense_id = p_expense_id;
  insert into event_expense_shares (participant_id, amount_minor, expense_id)
  select s.participant_id, s.amount_minor, p_expense_id
  from jsonb_to_recordset(p_shares) as s(participant_id uuid, amount_minor bigint);
end;
$$;

revoke all on function event_expense_insert(uuid, uuid, text, bigint, text, uuid, date, jsonb) from public, anon, authenticated;
revoke all on function event_expense_replace(uuid, text, bigint, text, uuid, date, jsonb) from public, anon, authenticated;

-- A participant's net in one currency, as balances() in shared/split.ts computes it:
-- paid - share + sent - received (positive = owed money).
create or replace function event_participant_balance(p_event_id uuid, p_participant uuid, p_currency text)
returns bigint
language sql
stable
set search_path = public
as $$
  select (
    coalesce((select sum(amount_minor) from event_expenses
      where event_id = p_event_id and currency = p_currency and paid_by = p_participant), 0)
    - coalesce((select sum(s.amount_minor) from event_expense_shares s
      join event_expenses e on e.id = s.expense_id
      where e.event_id = p_event_id and e.currency = p_currency and s.participant_id = p_participant), 0)
    + coalesce((select sum(amount_minor) from event_settlements
      where event_id = p_event_id and currency = p_currency and from_participant = p_participant), 0)
    - coalesce((select sum(amount_minor) from event_settlements
      where event_id = p_event_id and currency = p_currency and to_participant = p_participant), 0)
  )::bigint;
$$;

-- Records a payment only up to the current debt. The event row lock serialises
-- payments per event, so two clients paying the same debt cannot both pass the check.
create or replace function event_settlement_insert(
  p_event_id uuid,
  p_created_by uuid,
  p_from uuid,
  p_to uuid,
  p_amount_minor bigint,
  p_currency text
) returns event_settlements
language plpgsql
set search_path = public
as $$
declare
  v_from bigint;
  v_to bigint;
  v_row event_settlements;
begin
  perform 1 from events where id = p_event_id for update;
  v_from := event_participant_balance(p_event_id, p_from, p_currency);
  v_to := event_participant_balance(p_event_id, p_to, p_currency);
  if v_from >= 0 or v_to <= 0 or p_amount_minor > least(-v_from, v_to) then
    raise exception 'settlement exceeds debt' using errcode = 'P0409';
  end if;
  insert into event_settlements (event_id, created_by, from_participant, to_participant, amount_minor, currency)
  values (p_event_id, p_created_by, p_from, p_to, p_amount_minor, p_currency)
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function event_participant_balance(uuid, uuid, text) from public, anon, authenticated;
revoke all on function event_settlement_insert(uuid, uuid, uuid, uuid, bigint, text) from public, anon, authenticated;

-- Web push subscriptions for the installed web app. RLS on with no policies:
-- service role only.
create table if not exists web_push_subscriptions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

alter table web_push_subscriptions enable row level security;

-- My Words: each user's English vocabulary. Service role only, like the rest of the API.
create table if not exists vocab_words (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references users(id) on delete cascade,
  word text not null check (length(word) between 1 and 40),
  word_key text not null,
  meaning_tr text check (meaning_tr is null or length(meaning_tr) <= 200),
  ipa text,
  audio_url text,
  senses jsonb not null default '[]'::jsonb,
  lookup text not null default 'failed' check (lookup in ('found', 'not_found', 'failed')),
  streak int not null default 0 check (streak between 0 and 3),
  learned_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, word_key)
);

create index if not exists vocab_words_user_created on vocab_words (user_id, created_at desc);

alter table vocab_words enable row level security;

-- One review answer in one statement, so two quick answers cannot both read the old streak.
-- A learned word is left as it is (no row returned).
create or replace function vocab_word_answer(p_id uuid, p_user uuid, p_know boolean)
returns setof vocab_words
language sql
as $$
  update vocab_words
  set streak = case when p_know then least(streak + 1, 3) else 0 end,
      learned_at = case when p_know and streak + 1 >= 3 then now() else null end,
      reviewed_at = now()
  where id = p_id and user_id = p_user and learned_at is null
  returning *;
$$;

revoke all on function vocab_word_answer(uuid, uuid, boolean) from public, anon, authenticated;

-- Whoever recorded an expense or a settlement may delete their account; the record stays.
alter table event_expenses alter column created_by drop not null;
alter table event_settlements alter column created_by drop not null;

-- Deletes an account in one transaction. Teams and events other people are still in pass to one of
-- them, and in those events the person becomes a guest named p_label, so no balance changes.
-- Returns false when there is no such account.
create or replace function account_delete(p_user uuid, p_label text)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_team uuid;
  v_event uuid;
  v_creator uuid;
  v_heir uuid;
begin
  -- One deletion at a time: two people who share a team would each need the other's row.
  perform pg_advisory_xact_lock(hashtext('account_delete'));

  -- Blocks new rows that refer to this account until the end.
  perform 1 from users where id = p_user for update;
  if not found then
    return false;
  end if;

  for v_team in
    select t.id from teams t
    where t.created_by = p_user
      or exists (select 1 from team_members m where m.team_id = t.id and m.user_id = p_user)
    order by t.id
    for update of t
  loop
    select m.user_id into v_heir from team_members m
    where m.team_id = v_team and m.user_id <> p_user
    order by (m.role = 'owner') desc, m.joined_at, m.user_id
    limit 1;
    if v_heir is null then
      delete from teams where id = v_team;
    else
      update team_members set role = 'owner' where team_id = v_team and user_id = v_heir;
      update teams set created_by = v_heir where id = v_team and created_by = p_user;
    end if;
  end loop;

  for v_event, v_creator in
    select e.id, e.created_by from events e
    where e.created_by = p_user
      or exists (select 1 from event_participants p where p.event_id = e.id and p.user_id = p_user)
    order by e.id
    for update of e
  loop
    if v_creator = p_user then
      select p.user_id into v_heir from event_participants p
      where p.event_id = v_event and p.user_id <> p_user
      order by p.created_at, p.id
      limit 1;
      if v_heir is null then
        delete from events where id = v_event;
        continue;
      end if;
      update events set created_by = v_heir where id = v_event;
    end if;
    delete from event_participants p
    where p.event_id = v_event and p.user_id = p_user
      and not exists (select 1 from event_expenses x where x.paid_by = p.id)
      and not exists (select 1 from event_expense_shares s where s.participant_id = p.id)
      and not exists (select 1 from event_settlements s where p.id in (s.from_participant, s.to_participant));
    update event_participants set user_id = null, display_name = p_label
    where event_id = v_event and user_id = p_user;
  end loop;

  update event_expenses set created_by = null where created_by = p_user;
  update event_settlements set created_by = null where created_by = p_user;
  delete from users where id = p_user;
  return true;
end;
$$;

revoke all on function account_delete(uuid, text) from public, anon, authenticated;

-- Takes a participant out of an event. The event row lock makes it wait for account_delete, which
-- may pass the event to this very person: the creator always stays, and then this returns false.
create or replace function event_participant_delete(p_id uuid)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform 1 from events
  where id = (select event_id from event_participants where id = p_id)
  for update;
  if exists (
    select 1 from event_participants p join events e on e.id = p.event_id
    where p.id = p_id and p.user_id = e.created_by
  ) then
    return false;
  end if;
  delete from event_participants where id = p_id;
  return true;
end;
$$;

revoke all on function event_participant_delete(uuid) from public, anon, authenticated;

-- When the owner last looked at an asset's amount. Unknown (null) for assets older than the column.
alter table assets add column if not exists checked_at timestamptz;
alter table assets alter column checked_at set default now();

-- Saves the "update amounts" screen: every listed asset is marked as checked, and gets the amount
-- when one is given. All or nothing: P0404 when an asset is gone or is not p_user's.
create or replace function assets_check(p_user uuid, p_items jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_saved int;
begin
  update assets a
  set amount = coalesce(i.amount, a.amount), checked_at = now()
  from jsonb_to_recordset(p_items) as i(id uuid, amount numeric)
  where a.id = i.id and a.user_id = p_user;
  get diagnostics v_saved = row_count;
  if v_saved <> jsonb_array_length(p_items) then
    raise exception 'asset not found' using errcode = 'P0404';
  end if;
end;
$$;

revoke all on function assets_check(uuid, jsonb) from public, anon, authenticated;

-- The bank a payment is made at, as an id of shared/banks.ts. The app offers to open that bank.
alter table payments add column if not exists bank text;
alter table recurring_payments add column if not exists bank text;

-- The monthly amount of a recurring series over time: [{"from":"yyyy-MM-01","amount":N|null,
-- "currency":"TRY"}, ...]. The latest entry with from<=period wins, a month's own amount in recurring_entries goes before it, and null
-- means that the amount is typed in every month. A line of recurring_entries.amounts with "kept":true, or an
-- empty list, is what a paid month showed before the monthly amount changed.
alter table recurring_payments add column if not exists amount_changes jsonb;

-- Secret fields, encrypted by the server (src/lib/sealed.ts) with a key this database never sees. The plain
-- column of the same name stays empty; it only holds a value in rows that are not encrypted
-- yet, and the label that account_delete leaves in display_name.
alter table payments add column if not exists name_enc text, add column if not exists amount_enc text, add column if not exists bank_enc text;
alter table payment_overrides add column if not exists amount_enc text, add column if not exists amounts_enc text;
alter table recurring_payments add column if not exists name_enc text, add column if not exists bank_enc text, add column if not exists amount_changes_enc text;
alter table recurring_entries add column if not exists amount_enc text, add column if not exists amounts_enc text;
alter table assets add column if not exists bank_name_enc text, add column if not exists amount_enc text;
alter table events add column if not exists name_enc text;
alter table event_participants add column if not exists display_name_enc text;
alter table event_expenses add column if not exists description_enc text, add column if not exists amount_minor_enc text;
alter table event_expense_shares add column if not exists amount_minor_enc text;
alter table event_settlements add column if not exists amount_minor_enc text;

alter table payments alter column name drop not null, alter column amount drop not null;
alter table recurring_payments alter column name drop not null;
alter table assets alter column bank_name drop not null, alter column amount drop not null;
alter table events alter column name drop not null;
alter table event_expenses alter column description drop not null, alter column amount_minor drop not null;
alter table event_expense_shares alter column amount_minor drop not null;
alter table event_settlements alter column amount_minor drop not null;

-- A required field still needs a value, in one column or the other.
alter table payments drop constraint if exists payments_filled;
alter table payments add constraint payments_filled
  check (num_nonnulls(name, name_enc) > 0 and num_nonnulls(amount, amount_enc) > 0);
alter table recurring_payments drop constraint if exists recurring_payments_filled;
alter table recurring_payments add constraint recurring_payments_filled check (num_nonnulls(name, name_enc) > 0);
alter table assets drop constraint if exists assets_filled;
alter table assets add constraint assets_filled
  check (num_nonnulls(bank_name, bank_name_enc) > 0 and num_nonnulls(amount, amount_enc) > 0);
alter table events drop constraint if exists events_filled;
alter table events add constraint events_filled check (num_nonnulls(name, name_enc) > 0);
alter table event_participants drop constraint if exists event_participants_check;
alter table event_participants drop constraint if exists event_participants_filled;
alter table event_participants add constraint event_participants_filled
  check ((user_id is null) = (num_nonnulls(display_name, display_name_enc) > 0));
alter table event_expenses drop constraint if exists event_expenses_filled;
alter table event_expenses add constraint event_expenses_filled
  check (num_nonnulls(description, description_enc) > 0 and num_nonnulls(amount_minor, amount_minor_enc) > 0);
alter table event_expense_shares drop constraint if exists event_expense_shares_filled;
alter table event_expense_shares add constraint event_expense_shares_filled check (num_nonnulls(amount_minor, amount_minor_enc) > 0);
alter table event_settlements drop constraint if exists event_settlements_filled;
alter table event_settlements add constraint event_settlements_filled check (num_nonnulls(amount_minor, amount_minor_enc) > 0);

-- Goes up with every change of a balance, so that one computed by the server can be told apart from one that
-- is out of date. Other changes must not touch the event: account_delete clears created_by in events the person
-- has left without locking them, and would deadlock with an edit.
alter table events add column if not exists ledger_version bigint not null default 0;

create or replace function event_ledger_changed()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update events set ledger_version = ledger_version + 1
  where id = case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  return null;
end;
$$;

drop trigger if exists event_expenses_ledger on event_expenses;
create trigger event_expenses_ledger
  after insert or delete or update of amount_minor, amount_minor_enc, currency, paid_by on event_expenses
  for each row execute function event_ledger_changed();
drop trigger if exists event_settlements_ledger on event_settlements;
create trigger event_settlements_ledger
  after insert or delete or update of amount_minor, amount_minor_enc, currency, from_participant, to_participant on event_settlements
  for each row execute function event_ledger_changed();

-- The encrypted forms of event_expense_insert, event_expense_replace, event_settlement_insert and assets_check.
create or replace function event_expense_insert_sealed(
  p_event_id uuid,
  p_created_by uuid,
  p_description_enc text,
  p_amount_minor_enc text,
  p_currency text,
  p_paid_by uuid,
  p_spent_on date,
  p_shares jsonb
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
begin
  perform 1 from events where id = p_event_id for update;
  insert into event_expenses (event_id, created_by, description_enc, amount_minor_enc, currency, paid_by, spent_on)
  values (p_event_id, p_created_by, p_description_enc, p_amount_minor_enc, p_currency, p_paid_by, p_spent_on)
  returning id into v_id;
  insert into event_expense_shares (participant_id, amount_minor_enc, expense_id)
  select s.participant_id, s.amount_minor_enc, v_id
  from jsonb_to_recordset(p_shares) as s(participant_id uuid, amount_minor_enc text);
  return v_id;
end;
$$;

create or replace function event_expense_replace_sealed(
  p_expense_id uuid,
  p_description_enc text,
  p_amount_minor_enc text,
  p_currency text,
  p_paid_by uuid,
  p_spent_on date,
  p_shares jsonb
) returns void
language plpgsql
set search_path = public
as $$
begin
  -- The event before the expense, in the order account_delete locks them.
  perform 1 from events where id = (select event_id from event_expenses where id = p_expense_id) for update;
  update event_expenses
  set description = null,
      description_enc = p_description_enc,
      amount_minor = null,
      amount_minor_enc = p_amount_minor_enc,
      currency = p_currency,
      paid_by = p_paid_by,
      spent_on = p_spent_on
  where id = p_expense_id;
  if not found then
    raise exception 'Expense % not found', p_expense_id using errcode = 'P0002';
  end if;
  delete from event_expense_shares where expense_id = p_expense_id;
  insert into event_expense_shares (participant_id, amount_minor_enc, expense_id)
  select s.participant_id, s.amount_minor_enc, p_expense_id
  from jsonb_to_recordset(p_shares) as s(participant_id uuid, amount_minor_enc text);
end;
$$;

-- The server checked the amount against the balance at p_ledger_version. P0410 when that is out of date;
-- the event row lock keeps it from changing until this payment is in.
create or replace function event_settlement_insert_sealed(
  p_event_id uuid,
  p_created_by uuid,
  p_from uuid,
  p_to uuid,
  p_amount_minor_enc text,
  p_currency text,
  p_ledger_version bigint
) returns event_settlements
language plpgsql
set search_path = public
as $$
declare
  v_version bigint;
  v_row event_settlements;
begin
  select ledger_version into v_version from events where id = p_event_id for update;
  if v_version is distinct from p_ledger_version then
    raise exception 'event changed' using errcode = 'P0410';
  end if;
  insert into event_settlements (event_id, created_by, from_participant, to_participant, amount_minor_enc, currency)
  values (p_event_id, p_created_by, p_from, p_to, p_amount_minor_enc, p_currency)
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function assets_check_sealed(p_user uuid, p_items jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_saved int;
begin
  update assets a
  set amount = case when i.amount_enc is null then a.amount end,
      amount_enc = coalesce(i.amount_enc, a.amount_enc),
      checked_at = now()
  from jsonb_to_recordset(p_items) as i(id uuid, amount_enc text)
  where a.id = i.id and a.user_id = p_user;
  get diagnostics v_saved = row_count;
  if v_saved <> jsonb_array_length(p_items) then
    raise exception 'asset not found' using errcode = 'P0404';
  end if;
end;
$$;

-- Deletes lock the event before its row, as every other write does. The ledger trigger locks the event as
-- well, so a plain delete would take the two the other way round and could deadlock.
create or replace function event_expense_delete(p_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform 1 from events where id = (select event_id from event_expenses where id = p_id) for update;
  delete from event_expenses where id = p_id;
end;
$$;

create or replace function event_settlement_delete(p_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform 1 from events where id = (select event_id from event_settlements where id = p_id) for update;
  delete from event_settlements where id = p_id;
end;
$$;

revoke all on function event_expense_delete(uuid) from public, anon, authenticated;
revoke all on function event_settlement_delete(uuid) from public, anon, authenticated;
revoke all on function event_ledger_changed() from public, anon, authenticated;
revoke all on function event_expense_insert_sealed(uuid, uuid, text, text, text, uuid, date, jsonb) from public, anon, authenticated;
revoke all on function event_expense_replace_sealed(uuid, text, text, text, uuid, date, jsonb) from public, anon, authenticated;
revoke all on function event_settlement_insert_sealed(uuid, uuid, uuid, uuid, text, text, bigint) from public, anon, authenticated;
revoke all on function assets_check_sealed(uuid, jsonb) from public, anon, authenticated;

-- An older database may still have policies, under names this file no longer knows, that let the
-- anon key in. Keep this block last: it removes every policy.
do $$
declare
  p record;
begin
  for p in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;
