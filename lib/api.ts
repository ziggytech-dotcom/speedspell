// API base URL — relative in browser/web, absolute when running inside Capacitor native app
const isCapacitor = typeof window !== "undefined" && !!(window as any).Capacitor?.isNativePlatform?.();

export const API_BASE = isCapacitor ? "https://speedspell.app" : "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
