export const PROTECTED_OWNER_EMAIL = 'darbacademy3@gmail.com';

export function isProtectedOwnerEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === PROTECTED_OWNER_EMAIL;
}
