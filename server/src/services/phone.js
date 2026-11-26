const KENYAN_MSISDN_REGEX = /^254[17]\d{8}$/;

/**
 * Accepts any reasonable Kenyan mobile format and returns a normalized
 * 254XXXXXXXXX string, or an error describing why it was rejected.
 *
 * Accepted inputs:
 *   +254712345678   254712345678   0712345678   712345678
 *   with spaces/hyphens/dots:  0712 345 678   +254-712-345-678
 */
function normalizeKenyanPhoneNumber(input) {
  if (input == null || typeof input !== 'string') {
    return { isValid: false, error: 'Phone number must be a string.' };
  }

  // Strip everything except digits and a single leading '+'
  let cleaned = input.trim().replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+')) cleaned = cleaned.substring(1);
  if (!/^\d+$/.test(cleaned)) {
    return { isValid: false, error: 'Phone number contains invalid characters.' };
  }

  if (cleaned.startsWith('0') && (cleaned.startsWith('07') || cleaned.startsWith('01'))) {
    cleaned = '254' + cleaned.substring(1);
  } else if (cleaned.length === 9 && (cleaned.startsWith('7') || cleaned.startsWith('1'))) {
    cleaned = '254' + cleaned;
  }

  if (!KENYAN_MSISDN_REGEX.test(cleaned)) {
    return {
      isValid: false,
      error: 'Invalid Kenyan mobile number. Use 07XXXXXXXX, 01XXXXXXXX, or +2547XXXXXXXX.',
    };
  }

  return { isValid: true, normalized: cleaned };
}

/**
 * 254712345678 -> "0712 345 678" for display only. Never send this to Daraja.
 */
function formatForDisplay(msisdn) {
  if (!KENYAN_MSISDN_REGEX.test(msisdn)) return msisdn;
  const local = '0' + msisdn.substring(3); // 254712345678 -> 0712345678
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

module.exports = { normalizeKenyanPhoneNumber, formatForDisplay, KENYAN_MSISDN_REGEX };