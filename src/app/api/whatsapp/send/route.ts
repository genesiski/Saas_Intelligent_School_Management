import { NextResponse } from "next/server";

type WhatsAppPaymentRequest = {
  messageType?: unknown;
  phone?: unknown;
  studentName?: unknown;
  amount?: unknown;
  month?: unknown;
  concept?: unknown;
  paymentMethod?: unknown;
  balance?: unknown;
  change?: unknown;
  receiptUrl?: unknown;
};

const currency = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function isFiniteAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as WhatsAppPaymentRequest;
    const {
      messageType = "payment",
      phone,
      studentName,
      amount,
      month,
      concept,
      paymentMethod,
      balance,
      change = 0,
      receiptUrl,
    } = body;

    if (
      (messageType !== "payment" && messageType !== "reminder") ||
      typeof phone !== "string" ||
      typeof studentName !== "string" ||
      !isFiniteAmount(amount) ||
      typeof month !== "string" ||
      typeof concept !== "string" ||
      typeof paymentMethod !== "string" ||
      !isFiniteAmount(balance) ||
      !isFiniteAmount(change) ||
      (messageType === "payment" && typeof receiptUrl !== "string") ||
      (messageType === "reminder" && balance <= 0)
    ) {
      return NextResponse.json(
        { success: false, error: "Faltan datos válidos para enviar el comprobante." },
        { status: 400 },
      );
    }

    const apiUrl = process.env.WHATSAPP_API_URL;
    const instanceName = process.env.WHATSAPP_INSTANCE_NAME;
    const apiKey = process.env.WHATSAPP_API_KEY;
    if (!apiUrl || !instanceName || !apiKey) {
      throw new Error("La integración de WhatsApp no está configurada.");
    }

    const cleanPhone = phone.replace(/\D/g, "");
    if (!cleanPhone) {
      return NextResponse.json(
        { success: false, error: "El número de teléfono no es válido." },
        { status: 400 },
      );
    }

    const formattedPhone = cleanPhone.startsWith("0")
      ? `593${cleanPhone.slice(1)}`
      : cleanPhone;
    const balanceMessage =
      balance > 0
        ? `Saldo pendiente: ${currency.format(balance)}`
        : balance < 0
          ? `Saldo a favor: ${currency.format(Math.abs(balance))}`
          : change > 0
            ? `Cambio a entregar: ${currency.format(change)}`
            : "Pago completo";
    const message =
      messageType === "reminder"
        ? [
            "*EDUCONTROL*",
            "Gestión financiera institucional",
            "",
            "*📣 RECORDATORIO DE SALDO PENDIENTE*",
            "",
            `👤 *Estudiante:* ${studentName}`,
            `📄 *Concepto:* ${concept} — ${month}`,
            `📌 *Saldo pendiente:* ${currency.format(balance)}`,
            "",
            "Le invitamos cordialmente a regularizar el saldo pendiente. Si ya realizó el pago, por favor ignore este mensaje.",
            "",
            "Gracias por su atención y por confiar en EduControl.",
          ].join("\n")
        : [
            "*EDUCONTROL*",
            "Gestión financiera institucional",
            "",
            "*🧾 RECIBO / COMPROBANTE DE PAGO*",
            "",
            `👤 *Estudiante:* ${studentName}`,
            `📄 *Concepto:* ${concept} — ${month}`,
            `💵 *Monto pagado:* ${currency.format(amount)}`,
            `💳 *Método de pago:* ${paymentMethod}`,
            `📌 *Estado / Saldo:* ${balanceMessage}`,
            "",
            `📥 *Descarga tu comprobante PDF:* ${receiptUrl}`,
            "",
            "Gracias por confiar en EduControl. ¡Agradecemos su puntualidad y compromiso!",
          ].join("\n");

    const endpoint = `${apiUrl.replace(/\/+$/, "")}/message/sendText/${encodeURIComponent(instanceName)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
      },
      body: JSON.stringify({
        number: formattedPhone,
        text: message,
      }),
    });

    const data: unknown = await response.json();
    if (!response.ok) {
      throw new Error("No se pudo enviar el mensaje por WhatsApp.");
    }

    return NextResponse.json({ success: true, data });
  } catch (error: unknown) {
    console.error("Error en ruta de WhatsApp:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Error al enviar el mensaje por WhatsApp.",
      },
      { status: 500 },
    );
  }
}
