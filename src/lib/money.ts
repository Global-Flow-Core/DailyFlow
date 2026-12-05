/**
 * Montants : DailyFlow stocke chaque montant en plus petite unité de la devise
 * (entier) avec son code devise. XOF et XAF n'ont pas de décimales ; NGN, GHS,
 * KES, USD et EUR en ont deux.
 */
export const SUPPORTED_CURRENCIES = ["XOF", "XAF", "NGN", "GHS", "KES", "USD", "EUR"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

/** Nombre de décimales de la devise (0 pour XOF/XAF, 2 pour les autres). */
export function currencyExponent(currency: CurrencyCode): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits as number;
}

/**
 * Convertit un montant en plus petite unité vers sa valeur décimale d'affichage.
 * Réservé à l'affichage : les calculs se font toujours sur les entiers.
 */
export function fromMinorUnits(minor: bigint | number, currency: CurrencyCode): number {
  return Number(minor) / 10 ** currencyExponent(currency);
}

export function formatMoney(
  minor: bigint | number,
  currency: CurrencyCode,
  locale: string = "fr-FR",
): string {
  const digits = currencyExponent(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(fromMinorUnits(minor, currency));
}
