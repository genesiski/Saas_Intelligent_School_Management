create or replace function public.register_caja_payment_with_date(
  p_student_id uuid,
  p_concept text,
  p_period text,
  p_amount numeric,
  p_base_amount numeric,
  p_payment_method text,
  p_reference_month text,
  p_payment_date timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_payment_id text;
  v_updated_rows integer;
begin
  if p_payment_date is not null
    and to_char(p_payment_date at time zone 'UTC', 'YYYY-MM') <> p_reference_month
  then
    raise exception 'La fecha del pago debe pertenecer al mes de referencia.'
      using errcode = '22023';
  end if;

  v_result := public.register_caja_payment(
    p_student_id,
    p_concept,
    p_period,
    p_amount,
    p_base_amount,
    p_payment_method,
    p_reference_month
  );

  if p_payment_date is not null then
    v_payment_id := v_result ->> 'payment_id';

    update public.payments
    set created_at = p_payment_date
    where id::text = v_payment_id
      and student_id = p_student_id;

    get diagnostics v_updated_rows = row_count;
    if v_updated_rows <> 1 then
      raise exception 'No se pudo asignar la fecha solicitada al pago.'
        using errcode = '22023';
    end if;
  end if;

  return v_result;
end;
$$;

revoke all on function public.register_caja_payment_with_date(
  uuid, text, text, numeric, numeric, text, text, timestamptz
) from public, anon;
grant execute on function public.register_caja_payment_with_date(
  uuid, text, text, numeric, numeric, text, text, timestamptz
) to authenticated;
