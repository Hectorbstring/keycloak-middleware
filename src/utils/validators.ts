const paisesValidos = { MZ: "Mozambique", BR:"Brasil", PT:"Portugal" /* + */ };

export const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const phoneRegex = /^\+?[0-9]{7,15}$/;
export const domainRegex = /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const countryRegex = /^[A-Z]{2}$/;

export function validateCountry(code: string) {
  return countryRegex.test(code.toUpperCase()) && code.toUpperCase() in paisesValidos;
}
