import { useEffect, useState } from "react";
export function Toast() {
  const [message, set] = useState("");
  useEffect(() => {
    let timer: number;
    function notify(e: Event) {
      set((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => set(""), 5500);
    }
    window.addEventListener("notice", notify);
    return () => {
      window.removeEventListener("notice", notify);
      clearTimeout(timer);
    };
  }, []);
  return message ? (
    <div
      role="alert"
      className="notice fixed bottom-4 right-4 max-w-sm rounded-xl bg-slate-900 text-white p-4 shadow-lg z-50"
    >
      {message}
    </div>
  ) : null;
}
