import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export const http = axios.create({
  baseURL: "/api",
  headers: { "X-TenderIQ": "1" },
});
let refresh: Promise<unknown> | undefined;
http.interceptors.response.use(
  (r) => r,
  async (e) => {
    const c = e.config;
    if (e.response?.status === 401 && !c.retry && !c.url.startsWith("/auth")) {
      c.retry = true;
      await (refresh ??= http
        .post("/auth/refresh")
        .finally(() => (refresh = undefined)));
      return http(c);
    }
    throw new Error(e.response?.data?.error || e.message);
  },
);
export const get = async (url: string) => (await http.get(url)).data.data;
export async function act(
  url: string,
  data?: unknown,
  remove = false,
  progress?: (percent: number) => void,
) {
  try {
    const result = remove
      ? await http.delete(url)
      : await http.post(
          url,
          data,
          progress
            ? {
                onUploadProgress: (e) => {
                  if (e.total) progress(Math.round((e.loaded * 100) / e.total));
                },
              }
            : {},
        );
    void cache.invalidateQueries({
      predicate: (q) =>
        q.queryKey[0] !== "health" &&
        (q.queryKey[0] !== "me" || url.startsWith("/auth")),
    });
    return result.data.data;
  } catch (e) {
    window.dispatchEvent(
      new CustomEvent("notice", { detail: (e as Error).message }),
    );
    return null;
  }
}
