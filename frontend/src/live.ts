import { useEffect, useState } from "react";
import { cache, get } from "./client";

export function useLive(account?: string) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(false);
    if (!account) return;
    let closed = false,
      source: EventSource,
      retry = 0,
      watchdog = 0,
      debounce = 0,
      delay = 1500;
    const refresh = () =>
      cache.invalidateQueries({
        predicate: (q) => !["me", "health"].includes(String(q.queryKey[0])),
      });
    function reconnect() {
      source.close();
      clearTimeout(watchdog);
      if (closed) return;
      setLive(false);
      clearTimeout(retry);
      retry = window.setTimeout(async () => {
        try {
          const me = await get("/me");
          if (closed) return;
          if (me.email !== account) {
            window.location.reload();
            return;
          }
          connect();
        } catch {
          if (!closed) {
            void cache.invalidateQueries({ queryKey: ["me"] });
            reconnect();
          }
        }
      }, delay);
      delay = Math.min(30000, delay * 2);
    }
    function pulse() {
      clearTimeout(watchdog);
      watchdog = window.setTimeout(reconnect, 40000);
    }
    function connect() {
      source = new EventSource("/api/events");
      pulse();
      source.addEventListener("connected", () => {
        delay = 1500;
        setLive(true);
        pulse();
        void refresh();
      });
      source.addEventListener("heartbeat", pulse);
      source.addEventListener("signedout", () => {
        source.close();
        clearTimeout(watchdog);
        setLive(false);
        cache.clear();
        window.location.replace("/login");
      });
      source.onmessage = () => {
        pulse();
        clearTimeout(debounce);
        debounce = window.setTimeout(() => void refresh(), 120);
      };
      source.onerror = reconnect;
    }
    connect();
    const fallback = window.setInterval(() => {
      if (source.readyState !== EventSource.OPEN) void refresh();
    }, 15000);
    return () => {
      closed = true;
      source.close();
      clearInterval(fallback);
      clearTimeout(retry);
      clearTimeout(watchdog);
      clearTimeout(debounce);
    };
  }, [account]);
  return live;
}
