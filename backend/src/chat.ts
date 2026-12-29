import { api, db, owner, id, fail, ok } from "./api.js";
import { documentFor, python } from "./documents.js";
import { z } from "zod";
import { embeddedSearch } from "./embedded.js";
const url = "/tenders/:id/chat";
api.get(url, async (q, r) =>
  ok(
    r,
    await db.chatSession.findMany({
      where: { ownerId: owner(r), tenderId: id(q.params.id) },
      orderBy: { createdAt: "desc" },
      include: {
        chatMessages: {
          orderBy: { createdAt: "asc" },
          include: {
            citations: {
              include: { chunk: { select: { content: true, page: true } } },
            },
          },
        },
      },
    }),
  ),
);
api.delete(url + "/:session", async (q, r) =>
  ok(
    r,
    await db.chatSession.deleteMany({
      where: {
        id: id(q.params.session),
        ownerId: owner(r),
        tenderId: id(q.params.id),
      },
    }),
  ),
);
api.post(url, async (q, r) => {
  const d = await documentFor(owner(r), q.params.id);
  if (d.status !== "READY") fail(409, "Document is not ready");
  const { question, k, session, external } = z
    .object({
      question: z.string().trim().min(1).max(800),
      k: z.number().int().min(1).max(10),
      external: z.boolean().default(false),
      session: z.uuid().optional(),
    })
    .parse(q.body);
  const scope = { ownerId: d.ownerId, tenderId: d.tenderId };
  if (session)
    await db.chatSession.findFirstOrThrow({ where: { ...scope, id: session } });
  const target = { owner: d.ownerId, tender: d.tenderId };
  const embedded = process.env.EMBEDDED_DEMO === "1";
  if (!embedded) await python("/index", target);
  const answer = z
    .object({ text: z.string(), ids: z.array(z.uuid()) })
    .parse(
      embedded
        ? await embeddedSearch(d.ownerId, d.tenderId, question, k, external)
        : await python("/ask", { ...target, question, k, external }),
    );
  const result = await db.$transaction(async (tx) => {
    const chatSessionId =
      session ||
      (
        await tx.chatSession.create({
          data: { ...scope, title: question.slice(0, 64) },
        })
      ).id;
    const data = { ...scope, chatSessionId };
    const user = await tx.chatMessage.create({
      data: { ...data, role: "user", content: question },
    });
    const message = await tx.chatMessage.create({
      data: {
        ...data,
        createdAt: new Date(user.createdAt.getTime() + 1),
        role: "assistant",
        content: answer.text,
      },
    });
    await tx.citation.createMany({
      data: answer.ids.map((chunkId) => ({
        ...scope,
        messageId: message.id,
        chunkId,
      })),
    });
    return chatSessionId;
  });
  ok(r, result);
});
