import { subscribe, publish, revokeStream } from "./live.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { randomBytes, createHash } from "node:crypto";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import express, { type Response } from "express";
import { z } from "zod";
import { api, db, ok, fail, owner, required } from "./api.js";
const secret = z
  .string()
  .min(32)
  .parse(process.env.JWT_SECRET || randomBytes(48).toString("hex"));
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const day = 86400000;
const cookie = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api",
};
function issue(r: Response, sub: string, sid: string, refresh: string) {
  r.cookie("access", jwt.sign({ sub, sid }, secret, { expiresIn: "15m" }), {
    ...cookie,
    maxAge: 900000,
  });
  r.cookie("refresh", refresh, {
    ...cookie,
    maxAge: 7 * day,
    path: "/api/auth",
  });
}
api.use(cookieParser(), express.json({ limit: "256kb" }), (q, r, next) => {
  if (!["GET", "HEAD"].includes(q.method) && q.get("X-TenderIQ") !== "1")
    fail(403, "Missing request header");
  next();
});
const limit = rateLimit({
  windowMs: 600000,
  limit: 25,
  message: { ok: false, error: "Try again in ten minutes", data: null },
});
const credentials = z.object({
  email: z.email().toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72, "Maximum 72 password bytes"),
});
api.post(["/auth/register", "/auth/login"], limit, async (q, r) => {
  const { email, password } = credentials.parse(q.body);
  if (q.path.endsWith("register")) {
    await db.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 12) },
    });
    return ok(r, email);
  }
  const user = await db.user.findUnique({ where: { email } });
  if (
    !user?.passwordHash ||
    !(await bcrypt.compare(password, user.passwordHash))
  )
    return fail(401, "Invalid email or password");
  const token = randomBytes(32).toString("hex");
  const session = await db.session.create({
    data: {
      ownerId: user.id,
      tokenHash: hash(token),
      expiresAt: new Date(Date.now() + 7 * day),
    },
  });
  issue(r, user.id, session.id, token);
  ok(r, email);
});
api.post("/auth/logout", async (q, r) => {
  const ended = await db.session.updateManyAndReturn({
    where: { tokenHash: hash(q.cookies.refresh || "") },
    data: { revokedAt: new Date() },
  });
  for (const row of ended) revokeStream(row.ownerId, row.id);
  r.clearCookie("access", cookie).clearCookie("refresh", {
    ...cookie,
    path: "/api/auth",
  });
  ok(r, true);
});
api.post("/auth/refresh", async (q, r) => {
  const token = randomBytes(32).toString("hex");
  const [s] = await db.session.updateManyAndReturn({
    where: {
      tokenHash: hash(q.cookies.refresh || ""),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: { tokenHash: hash(token) },
  });
  if (!s) return fail(401, "Session expired");
  issue(r, s.ownerId, s.id, token);
  ok(r, true);
});
api.use(async (q, r, next) => {
  let claims;
  try {
    claims = jwt.verify(q.cookies.access, secret, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
  } catch {
    return fail(401, "Please sign in");
  }
  const s = await db.session.findFirst({
    where: {
      id: claims.sid,
      ownerId: String(claims.sub),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { owner: { select: { email: true } } },
  });
  if (s) {
    r.locals.owner = s.ownerId;
    r.locals.session = s.id;
    r.locals.expires = Math.min(
      s.expiresAt.getTime(),
      Number(claims.exp) * 1000,
    );
    if (["POST", "DELETE", "PUT", "PATCH"].includes(q.method)) {
      r.once("finish", () => {
        if (r.statusCode >= 200 && r.statusCode < 300) publish(s.ownerId);
      });
    }
    r.locals.email = s.owner.email;
  }
  next();
}, required);
api.get("/me", (_q, r) => ok(r, { email: r.locals.email, id: owner(r) }));
api.get("/events", (_q, r) =>
  subscribe(owner(r), r.locals.session, r.locals.expires, r),
);
