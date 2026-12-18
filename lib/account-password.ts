// Shared by the administrative creation and password-change endpoints.
export function validAccountPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 &&
    new TextEncoder().encode(value).length <= 72 &&
    /\S/.test(value) && !value.includes("\0");
}
export const ACCOUNT_PASSWORD_HINT = "Le mot de passe doit contenir au moins 12 caractères (72 octets maximum).";
