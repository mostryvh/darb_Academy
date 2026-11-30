import axios, { AxiosError } from 'axios';

export const TOKEN_STORAGE_KEY = 'darb_token';

export function getStoredToken(): string | null {
  try {
    const tabToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (tabToken) {
      return tabToken;
    }
    const sharedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (sharedToken) {
      // Pin token to this browser tab so logging into another role in another tab cannot hijack this session
      sessionStorage.setItem(TOKEN_STORAGE_KEY, sharedToken);
    }
    return sharedToken;
  } catch {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  }
}

export function setStoredToken(token: string): void {
  try {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

const baseURL = import.meta.env.DEV
  ? '/api/v1'
  : import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

interface ErrorPayload {
  message?: string;
  errors?: Array<{ field?: string; message?: string }>;
}

export function extractApiErrorMessage(error: unknown, fallback = 'حدث خطأ غير متوقع، يرجى المحاولة مجدداً.'): string {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ErrorPayload>;
    const payload = axiosError.response?.data;
    if (payload?.errors && payload.errors.length > 0 && payload.errors[0]?.message) {
      return payload.errors[0].message;
    }
    if (payload?.message) {
      return payload.message;
    }
    if (axiosError.code === 'ECONNABORTED') {
      return 'انتهت مهلة الاتصال بالخادم.';
    }
    if (!axiosError.response) {
      return 'تعذر الاتصال بالخادم. تأكد من تشغيل الخادم الخلفي.';
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
