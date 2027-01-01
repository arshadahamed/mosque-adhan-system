import axios from "axios";
import { useAuthStore } from "../store/auth";

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "/api/v1",
  withCredentials: true,
});

// Automatically attach the active Bearer token when available
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Deduplicate concurrent refresh calls so single-use token rotation never races
let refreshInFlight: Promise<string> | null = null;

export async function refreshAccessTokenSingleFlight(): Promise<{
  accessToken: string;
  user?: { id: string; email: string; role: string };
}> {
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(
        `${process.env.NEXT_PUBLIC_API_URL ?? "/api/v1"}/auth/refresh`,
        {},
        { withCredentials: true }
      )
      .then((res) => {
        const { accessToken, user } = res.data.data;
        if (user) {
          useAuthStore.getState().setAuth(user, accessToken);
        } else {
          useAuthStore.getState().setAccessToken(accessToken);
        }
        return accessToken as string;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  const accessToken = await refreshInFlight;
  const currentUser = useAuthStore.getState().user ?? undefined;
  return { accessToken, user: currentUser };
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const isAuthEndpoint =
      typeof original?.url === "string" &&
      (original.url.includes("/auth/login") ||
        original.url.includes("/auth/register") ||
        original.url.includes("/auth/refresh") ||
        original.url.includes("/auth/2fa/verify"));

    if (error.response?.status === 401 && original && !original._retry && !isAuthEndpoint) {
      original._retry = true;
      try {
        const { accessToken } = await refreshAccessTokenSingleFlight();
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch {
        useAuthStore.getState().clear();
        if (typeof window !== "undefined") window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

/** The message the API sent with an error, or `fallback` when there is none. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) return fallback;
  const message = (error.response?.data as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof message === "string" ? message : fallback;
}
