import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "../../../../../../lib/prisma";
import { extractMemories } from "../../../../../../lib/extractMemories";
import { searchMemories } from "../../../../../../lib/searchMemories";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// Summarize oldest messages when conversation gets too long
async function summarizeIfNeeded(conversationId: string) {
  const messageCount = await prisma.message.count({
    where: { conversationId },
  });

  if (messageCount < 20) return;

  // Grab the oldest 15 messages
  const oldMessages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    take: 10,
  });

  // Build a transcript for Gemini to summarize
  const transcript = oldMessages
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  // Load existing summary (if any) so we can build on it
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  const prompt = conversation?.summary
    ? `Here is an existing summary of an earlier part of the conversation:\n"${conversation.summary}"\n\nHere are the next messages:\n${transcript}\n\nCombine the existing summary with these new messages into a single concise paragraph summary. Preserve all key facts and context.`
    : `Summarize this conversation concisely into a short paragraph. Preserve key facts, user preferences, and context:\n\n${transcript}`;

  const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL! });
  const result = await model.generateContent(prompt);
  const summary = result.response.text().trim();

  // Save summary and delete old messages
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { summary },
  });

  await prisma.message.deleteMany({
    where: {
      id: { in: oldMessages.map((m) => m.id) },
    },
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { content } = await request.json();

  if (!content || typeof content !== "string") {
    return Response.json({ error: "content is required" }, { status: 400 });
  }

  // 1. Verify conversation exists
  const conversation = await prisma.conversation.findUnique({
    where: { id },
  });

  if (!conversation) {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }

  // 2. Save user message
  await prisma.message.create({
    data: { role: "USER", content, conversationId: id },
  });

  // 3. Check if summarization is needed
  await summarizeIfNeeded(id);

  // 4. Reload conversation (summary may have been updated)
  const updatedConv = await prisma.conversation.findUnique({
    where: { id },
  });

  // 5. Load remaining messages
  const messages = await prisma.message.findMany({
    where: { conversationId: id },
    orderBy: { createdAt: "asc" },
  });

  // 6. Build Gemini message history
  const geminiHistory = messages.map((msg) => ({
    role: msg.role === "USER" ? "user" : "model",
    parts: [{ text: msg.content }],
  }));
  // Drop leading model messages — Gemini requires first message to be 'user'
  while (geminiHistory.length > 0 && geminiHistory[0].role === "model") {
    geminiHistory.shift();
  }

  // 7. Search for relevant memories
  const memories = await searchMemories(content);

  // 8. Build system instruction with memories + summary
  const systemParts: string[] = [
    "You are a helpful AI assistant with memory of past conversations.",
  ];

  if (memories.length > 0) {
    systemParts.push(
      `\nWhat you know about this user:\n${memories.map((m) => `- ${m.text}`).join("\n")}`,
    );
  }

  if (updatedConv?.summary) {
    systemParts.push(
      `\nSummary of earlier conversation:\n${updatedConv.summary}`,
    );
  }

  systemParts.push(
    "\nUse this context naturally. Do not explicitly reference your memories or records.",
  );

  const systemInstruction = systemParts.join("\n");

  // 8. Start streaming from Gemini
  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL!,
    ...(systemInstruction && { systemInstruction }),
  });
  const chat = model.startChat({
    history: geminiHistory.slice(0, -1),
  });
  const result = await chat.sendMessageStream(content);

  // 9. Return a streaming response
  const encoder = new TextEncoder();
  const messageCount = messages.length;

  const stream = new ReadableStream({
    async start(controller) {
      let fullText = "";

      for await (const chunk of result.stream) {
        const text = chunk.text();
        fullText += text;
        controller.enqueue(encoder.encode(text));
      }

      controller.close();

      // 10. Save complete assistant message to DB
      await prisma.message.create({
        data: {
          role: "ASSISTANT",
          content: fullText,
          conversationId: id,
        },
      });

      // 11. Auto-generate title on first exchange
      if (messageCount === 1) {
        const titleModel = genAI.getGenerativeModel({
          model: process.env.GEMINI_MODEL!,
        });
        const titleResult = await titleModel.generateContent(
          `Generate a short title (max 6 words, no quotes) for a conversation that starts with: "${content}"`,
        );
        const title = titleResult.response.text().trim();
        await prisma.conversation.update({
          where: { id },
          data: { title },
        });
      }

      // 12. Async fact extraction — fire and forget
      extractMemories(content, fullText, id).catch((err) =>
        console.error("Memory extraction failed:", err),
      );
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Injected-Memories": JSON.stringify(memories.map((m) => m.text)),
    },
  });
}
