import type { Response } from "express";

type Listener = { response: Response; session: string };
const streams = new Map<string, Set<Listener>>();

export function publish(account: string) {
  for (const { response } of streams.get(account) ?? []) {
    if (
      !response.destroyed &&
      !response.writableEnded &&
      !response.write("data: changed\n\n")
    )
      response.end();
  }
}

export function revokeStream(account: string, session: string) {
  for (const viewer of streams.get(account) ?? []) {
    if (viewer.session === session)
      viewer.response.end("event: signedout\ndata: logout\n\n");
  }
}

export function subscribe(
  account: string,
  session: string,
  expires: number,
  response: Response,
) {
  const viewers = streams.get(account) ?? new Set<Listener>();
  if (viewers.size >= 20) {
    response.sendStatus(429);
    return;
  }
  response.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "private, no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  const viewer = { response, session };
  streams.set(account, viewers);
  viewers.add(viewer);
  const heartbeat = setInterval(() => {
    if (!response.write("event: heartbeat\ndata: ping\n\n")) response.end();
  }, 15000);
  const end = setTimeout(
    () => response.end(),
    Math.max(0, expires - Date.now()),
  );
  response.on("close", () => {
    clearInterval(heartbeat);
    clearTimeout(end);
    viewers.delete(viewer);
    if (!viewers.size) streams.delete(account);
  });
  response.write("event: connected\ndata: ready\n\n");
}
