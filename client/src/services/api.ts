export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)mymusic_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken ?? readCsrfCookie();
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthExpiredEvent?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers: customHeaders, skipAuthExpiredEvent, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    method,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    const code = payload?.error?.code ?? 'API_ERROR';
    const message = payload?.error?.message ?? `Yêu cầu thất bại (${res.status})`;
    if (res.status === 401 && !skipAuthExpiredEvent) {
      window.dispatchEvent(new CustomEvent('mymusic:session-expired'));
    }
    throw new ApiError(res.status, code, message, payload?.error?.details);
  }

  return payload.data as T;
}

export function apiUploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`, true);
    xhr.withCredentials = true;

    const csrf = getCsrfToken();
    if (csrf) {
      xhr.setRequestHeader('X-CSRF-Token', csrf);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      let payload: { data?: T; error?: { code?: string; message?: string; details?: unknown } } | null = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload?.data !== undefined) {
        onProgress?.(100);
        resolve(payload.data);
        return;
      }

      if (xhr.status === 401) {
        window.dispatchEvent(new CustomEvent('mymusic:session-expired'));
      }

      reject(
        new ApiError(
          xhr.status,
          payload?.error?.code ?? 'UPLOAD_ERROR',
          payload?.error?.message ?? `Tải lên thất bại (${xhr.status})`,
          payload?.error?.details
        )
      );
    };

    xhr.onerror = () => {
      reject(new ApiError(0, 'NETWORK_ERROR', 'Lỗi kết nối mạng khi tải file lên.'));
    };

    xhr.send(formData);
  });
}
