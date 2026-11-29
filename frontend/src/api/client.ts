import axios, { AxiosError } from 'axios';

export const TOKEN_STORAGE_KEY = 'darb_token';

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
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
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
