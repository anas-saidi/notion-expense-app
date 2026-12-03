-- Additive companion storage. The server connects through the existing SQL pooler.
CREATE TABLE IF NOT EXISTS public.finance_device_links (
  id uuid PRIMARY KEY,
  household text NOT NULL,
  proof_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  initiated_by text NOT NULL,
  bound_at timestamptz,
  approved_user text,
  approved_email text,
  redeemed_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.finance_widget_grants (
  token_hash text PRIMARY KEY,
  household text NOT NULL,
  user_id text NOT NULL,
  email text,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS finance_widget_owner ON public.finance_widget_grants(household,user_id);
CREATE TABLE IF NOT EXISTS public.finance_push_devices (
  household text NOT NULL,
  endpoint_hash text NOT NULL,
  user_id text NOT NULL,
  email text,
  subscription jsonb NOT NULL,
  PRIMARY KEY (household,endpoint_hash)
);
CREATE INDEX IF NOT EXISTS finance_push_owner ON public.finance_push_devices(household,user_id);
CREATE TABLE IF NOT EXISTS public.finance_push_sent (
  household text NOT NULL,
  endpoint_hash text NOT NULL,
  occurrence text NOT NULL,
  due_kind text NOT NULL CHECK (due_kind IN ('today','overdue')),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household,endpoint_hash,occurrence,due_kind)
);
ALTER TABLE public.finance_device_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_widget_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_push_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_device_links, public.finance_widget_grants, public.finance_push_devices, public.finance_push_sent FROM anon, authenticated;
