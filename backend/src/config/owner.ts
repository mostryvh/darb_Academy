export const PROTECTED_OWNER_EMAIL = 'darbacademy3@gmail.com';

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isProtectedOwnerEmail(email: string | null | undefined): boolean {
  return normalizeEmail(email) === PROTECTED_OWNER_EMAIL;
}
