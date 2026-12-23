export function normalizePhoneForTel(phone: string | undefined | null): string {
  if (!phone) return "";
  return phone.replace(/[^\d+]/g, "");
}

export function normalizePhoneForWhatsApp(phone: string | undefined | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  // Auto-prefix India country code for standard 10-digit numbers
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppUrl(params: {
  phone?: string | null;
  contactPerson?: string | null;
  companyName?: string | null;
  service?: string | null;
}): string | null {
  const num = normalizePhoneForWhatsApp(params.phone);
  if (!num) return null;
  const greeting = params.contactPerson?.trim()
    ? `Hi ${params.contactPerson.trim()},`
    : "Hello,";
  const about = params.service?.trim()
    ? `regarding ${params.service.trim()}`
    : params.companyName?.trim()
    ? `regarding ${params.companyName.trim()}`
    : "regarding your inquiry";
  const text = `${greeting} reaching out from Levroun India Pvt Ltd ${about}. When is a good time to connect?`;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

export function buildMailtoUrl(params: {
  email?: string | null;
  contactPerson?: string | null;
  companyName?: string | null;
  service?: string | null;
}): string | null {
  const email = (params.email || "").trim();
  if (!email) return null;
  const subject = params.service?.trim()
    ? `Levroun India Pvt Ltd — ${params.service.trim()}`
    : params.companyName?.trim()
    ? `Levroun India Pvt Ltd — ${params.companyName.trim()}`
    : "Levroun India Pvt Ltd — Following up";
  const greeting = params.contactPerson?.trim()
    ? `Hi ${params.contactPerson.trim()},`
    : "Hello,";
  const body = `${greeting}\n\nThank you for connecting with Levroun India Pvt Ltd. Let us know a convenient time to discuss your requirements.\n\nWarm regards,\nLevroun India Pvt Ltd`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildTelUrl(phone?: string | null): string | null {
  const clean = normalizePhoneForTel(phone);
  return clean ? `tel:${clean}` : null;
}
