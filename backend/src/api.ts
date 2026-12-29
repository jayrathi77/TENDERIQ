import express, { type Response, type RequestHandler } from "express";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
export const db = new PrismaClient();
export const api = express.Router();
export const ok = (r: Response, data: unknown) =>
  r.json({ ok: true, data, error: null });
export function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status, public: true });
}
export const id = (s: unknown) => z.uuid().parse(s);
export const owner = (r: Response) => r.locals.owner as string;
export const required: RequestHandler = (q, r, next) => {
  if (!owner(r)) fail(401, "Please sign in");
  next();
};
