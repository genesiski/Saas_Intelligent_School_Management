create or replace function public.get_monthly_payment_totals(
  p_start timestamptz,
  p_end timestamptz
)
returns table (
  monthly_revenue numeric,
  cash_revenue numeric,
  transfer_revenue numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(sum(p.amount), 0)::numeric as monthly_revenue,
    coalesce(
      sum(p.amount) filter (where lower(p.payment_method::text) = 'efectivo'),
      0
    )::numeric as cash_revenue,
    coalesce(
      sum(p.amount) filter (where lower(p.payment_method::text) = 'transferencia'),
      0
    )::numeric as transfer_revenue
  from public.payments as p
  where p.created_at >= p_start
    and p.created_at < p_end;
$$;

grant execute on function public.get_monthly_payment_totals(timestamptz, timestamptz)
  to anon, authenticated;
