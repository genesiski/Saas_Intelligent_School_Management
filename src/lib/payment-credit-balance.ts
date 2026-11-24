type PaymentCreditMovement = {
  concept: string | null;
  remaining_balance: number | string | null;
};

function getCreditMovementCents(concept: string | null, label: string) {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = concept?.match(
    new RegExp(`${escapedLabel}:\\s*\\$?\\s*([\\d,]+(?:\\.\\d{1,2})?)`, "i"),
  );
  if (!match) return 0;

  const amount = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(amount)) {
    throw new Error("Se encontró un movimiento de saldo a favor no válido.");
  }
  return Math.round(amount * 100);
}

export function getAppliedPaymentCredit(concept: string | null) {
  return (
    getCreditMovementCents(concept, "Saldo a favor aplicado") / 100
  );
}

export function getPaymentCreditBalance(
  payments: PaymentCreditMovement[],
) {
  let balanceCents = 0;

  for (const payment of payments) {
    const generatedCreditCents = getCreditMovementCents(
      payment.concept,
      "Adelanto - Saldo a favor",
    );
    const appliedCreditCents = Math.round(
      getAppliedPaymentCredit(payment.concept) * 100,
    );
    const remainingBalance =
      payment.remaining_balance === null ||
      payment.remaining_balance === ""
        ? null
        : Number(payment.remaining_balance);

    if (remainingBalance !== null && !Number.isFinite(remainingBalance)) {
      throw new Error("Se encontró un saldo de pago no válido.");
    }

    if (
      generatedCreditCents === 0 &&
      appliedCreditCents === 0 &&
      remainingBalance !== null &&
      remainingBalance < 0
    ) {
      balanceCents = Math.round(Math.abs(remainingBalance) * 100);
    } else {
      balanceCents = Math.max(
        0,
        balanceCents + generatedCreditCents - appliedCreditCents,
      );
    }
  }

  return balanceCents / 100;
}
