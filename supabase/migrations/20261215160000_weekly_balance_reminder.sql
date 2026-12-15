-- Device preferences, isolated from the finance ledger and read mirror.
create table if not exists public.finance_balance_reminder_devices (
  id text primary key,
  owner_id text not null,
  subscription jsonb not null,
  claimed_week date
);
alter table public.finance_balance_reminder_devices enable row level security;
revoke all on table public.finance_balance_reminder_devices from anon, authenticated;
