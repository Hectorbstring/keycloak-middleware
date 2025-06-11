// src/utils/validators.ts

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validatePhone(phone: string): boolean {
  return /^\+?[0-9]{7,15}$/.test(phone);
}

export function validateDomain(domain: string): boolean {
  return /^[a-zA-Z0-9.-]+\.(com|org|net|edu|gov|co|mz)$/.test(domain);
}

export function validateTaxId(taxID: string): boolean {
  return /^[0-9]{6,15}$/.test(taxID);
}
const paisesValidos: Record<string, string> = {
  MZ: "Moçambique",
  BR: "Brasil",
  PT: "Portugal",
  AO: "Angola",
  ST: "São Tomé e Príncipe",
  CV: "Cabo Verde",
  GW: "Guiné-Bissau",
  TL: "Timor-Leste",
  // adiciona mais conforme necessário
};
export function validateCountryCode(code: string): boolean {
  return /^[A-Z]{2}$/.test(code) && code in paisesValidos;
}

export function getCountryName(code: string): string | undefined {
  return paisesValidos[code];
}