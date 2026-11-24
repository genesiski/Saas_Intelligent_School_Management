drop table if exists public.student_payment_credits;

create or replace function public.register_caja_payment(
  p_student_id uuid,
  p_concept text,
  p_period text,
  p_amount numeric,
  p_base_amount numeric,
  p_payment_method text,
  p_reference_month text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_student_created_at text;
  v_guardian_phone text;
  v_legacy_credit_balance numeric(12, 2);
  v_legacy_credit_created_at timestamptz;
  v_credit_balance numeric(12, 2);
  v_period_balance numeric(12, 2);
  v_due numeric(12, 2);
  v_applied_credit numeric(12, 2) := 0;
  v_remaining_balance numeric(12, 2);
  v_new_credit numeric(12, 2);
  v_surplus numeric(12, 2) := 0;
  v_recorded_amount numeric(12, 2);
  v_change numeric(12, 2) := 0;
  v_payment_type text;
  v_description text;
  v_payment public.payments%rowtype;
  v_payment_id text;
  v_amount numeric(12, 2);
  v_base_amount numeric(12, 2);
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión para registrar pagos.'
      using errcode = '42501';
  end if;

  select profile.school_id
    into v_school_id
  from public.profiles as profile
  where profile.id = (select auth.uid());

  if v_school_id is null then
    raise exception 'El usuario no tiene un colegio asignado.'
      using errcode = '42501';
  end if;

  if p_student_id is null
    or p_concept is null
    or p_payment_method is null
    or p_reference_month is null
    or p_concept not in ('Pensión Mes Actual', 'Matrícula')
    or p_payment_method not in ('efectivo', 'transferencia')
    or p_reference_month !~ '^\d{4}-(0[1-9]|1[0-2])$'
    or p_amount is null
    or p_base_amount is null
    or p_amount < 0
    or p_base_amount < 0
    or p_amount > 100000000
    or p_base_amount > 100000000
  then
    raise exception 'Los datos del pago no son válidos.'
      using errcode = '22023';
  end if;

  v_amount := round(p_amount, 2);
  v_base_amount := round(p_base_amount, 2);

  if p_concept = 'Pensión Mes Actual' then
    if p_period is null
      or p_period !~ '^\d{4}-(0[1-9]|1[0-2])$'
      or p_period > p_reference_month
    then
      raise exception 'Selecciona un período de pensión válido.'
        using errcode = '22023';
    end if;
  elsif p_period is not null then
    raise exception 'La matrícula no debe asociarse a un período mensual.'
      using errcode = '22023';
  end if;

  select student.created_at::text, student.guardian_phone
    into v_student_created_at, v_guardian_phone
  from public.students as student
  where student.id = p_student_id
    and student.school_id = v_school_id
  for update;

  if not found then
    raise exception 'El estudiante no pertenece al colegio activo.'
      using errcode = '42501';
  end if;

  if p_concept = 'Pensión Mes Actual' then
    if v_student_created_at is null
      or left(v_student_created_at, 7) !~ '^\d{4}-(0[1-9]|1[0-2])$'
      or p_period < left(v_student_created_at, 7)
    then
      raise exception 'El período de pago no puede ser anterior a la matrícula.'
        using errcode = '22023';
    end if;
  end if;

  if nullif(trim(v_guardian_phone), '') is null then
    raise exception 'El estudiante no tiene registrado el celular de su representante.'
      using errcode = '22023';
  end if;

  select
    -payment.remaining_balance,
    payment.created_at
  into v_legacy_credit_balance, v_legacy_credit_created_at
  from public.payments as payment
  where payment.school_id = v_school_id
    and payment.student_id = p_student_id
    and payment.remaining_balance < 0
    and coalesce(payment.concept, '') not like '%Adelanto - Saldo a favor:%'
    and coalesce(payment.concept, '') not like '%Saldo a favor aplicado:%'
  order by payment.created_at desc, payment.id desc
  limit 1;

  select greatest(
    coalesce(v_legacy_credit_balance, 0) +
      coalesce(
        sum(
          coalesce(
            nullif(
              replace(
                substring(
                  payment.concept
                  from 'Adelanto - Saldo a favor: \$([0-9,]+(\.[0-9]{1,2})?)'
                ),
                ',',
                ''
              ),
              ''
            )::numeric,
            0
          ) -
          coalesce(
            nullif(
              replace(
                substring(
                  payment.concept
                  from 'Saldo a favor aplicado: \$([0-9,]+(\.[0-9]{1,2})?)'
                ),
                ',',
                ''
              ),
              ''
            )::numeric,
            0
          )
        ),
        0
      ),
    0
  )
  into v_credit_balance
  from public.payments as payment
  where payment.school_id = v_school_id
    and payment.student_id = p_student_id
    and payment.created_at >= coalesce(
      v_legacy_credit_created_at,
      '-infinity'::timestamptz
    );

  if p_concept = 'Pensión Mes Actual' then
    select coalesce(
      payment.remaining_balance,
      greatest(v_base_amount - payment.amount, 0)
    )
    into v_period_balance
    from public.payments as payment
    where payment.school_id = v_school_id
      and payment.student_id = p_student_id
      and payment.payment_period = p_period
    order by payment.created_at desc, payment.id desc
    limit 1;
  else
    select coalesce(
      payment.remaining_balance,
      greatest(v_base_amount - payment.amount, 0)
    )
    into v_period_balance
    from public.payments as payment
    where payment.school_id = v_school_id
      and payment.student_id = p_student_id
      and (
        payment.concept = p_concept
        or left(payment.concept, length(p_concept) + 2) = p_concept || ' ('
      )
    order by payment.created_at desc, payment.id desc
    limit 1;
  end if;

  v_due := greatest(coalesce(v_period_balance, v_base_amount), 0);
  v_applied_credit := case
    when p_concept = 'Pensión Mes Actual'
      then least(v_credit_balance, v_due)
    else 0
  end;
  v_due := v_due - v_applied_credit;
  v_remaining_balance := greatest(v_due - v_amount, 0);

  if p_concept = 'Pensión Mes Actual' then
    if v_amount = 0 and v_applied_credit = 0 then
      raise exception 'Ingresa un monto mayor a cero o selecciona un período cubierto por saldo a favor.'
        using errcode = '22023';
    end if;

    v_surplus := greatest(v_amount - v_due, 0);
    v_new_credit := v_credit_balance - v_applied_credit + v_surplus;
    v_recorded_amount := v_amount + v_applied_credit;
    v_payment_type := case
      when v_surplus > 0 then 'Adelanto'
      when p_period < p_reference_month then 'Atrasado'
      when p_period > p_reference_month then 'Adelanto'
      else 'Mes Actual'
    end;
  else
    if v_amount <= 0 or v_due <= 0 then
      raise exception 'No existe un saldo pendiente para registrar.'
        using errcode = '22023';
    end if;

    if v_amount > v_due and p_payment_method = 'transferencia' then
      raise exception 'El monto de matrícula por transferencia no puede superar el saldo pendiente.'
        using errcode = '22023';
    end if;

    v_change := case
      when p_payment_method = 'efectivo' then greatest(v_amount - v_due, 0)
      else 0
    end;
    v_recorded_amount := v_amount - v_change;
    v_remaining_balance := greatest(v_due - v_recorded_amount, 0);
    v_new_credit := v_credit_balance;
  end if;

  v_description := p_concept;
  if p_period is not null then
    v_description := v_description || ' (' || p_period || ')';
  end if;
  if v_applied_credit > 0 then
    v_description := v_description || ' (Saldo a favor aplicado: $' ||
      to_char(v_applied_credit, 'FM9999999990.00') || ')';
  end if;
  if v_remaining_balance > 0 then
    v_description := v_description || ' (Abono parcial - Saldo pendiente: $' ||
      to_char(v_remaining_balance, 'FM9999999990.00') || ')';
  elsif v_surplus > 0 then
    v_description := v_description || ' (Adelanto - Saldo a favor: $' ||
      to_char(v_surplus, 'FM9999999990.00') || ')';
  elsif v_change > 0 then
    v_description := v_description || ' (Pago completo - Cambio entregado: $' ||
      to_char(v_change, 'FM9999999990.00') || ')';
  end if;

  v_payment := jsonb_populate_record(
    null::public.payments,
    jsonb_build_object(
      'school_id', v_school_id,
      'student_id', p_student_id,
      'amount', v_recorded_amount,
      'concept', v_description,
      'payment_period', p_period,
      'payment_type', v_payment_type,
      'remaining_balance', v_remaining_balance,
      'payment_method', p_payment_method
    )
  );

  insert into public.payments (
    school_id,
    student_id,
    amount,
    concept,
    payment_period,
    payment_type,
    remaining_balance,
    payment_method
  )
  values (
    v_payment.school_id,
    v_payment.student_id,
    v_payment.amount,
    v_payment.concept,
    v_payment.payment_period,
    v_payment.payment_type,
    v_payment.remaining_balance,
    v_payment.payment_method
  )
  returning id::text into v_payment_id;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'recorded_amount', v_recorded_amount,
    'applied_credit', v_applied_credit,
    'credit_balance', v_new_credit,
    'remaining_balance', v_remaining_balance,
    'change_amount', v_change,
    'guardian_phone', trim(v_guardian_phone)
  );
end;
$$;

revoke all on function public.register_caja_payment(
  uuid, text, text, numeric, numeric, text, text
) from public, anon;
grant execute on function public.register_caja_payment(
  uuid, text, text, numeric, numeric, text, text
) to authenticated;
