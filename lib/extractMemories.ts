import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "./prisma";
import { embedText } from "./embeddings";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function extractMemories(
  userMessage: string,
  assistantMessage: string,
  conversationId: string
) {
  const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL! });

  const result = await model.generateContent(
    `Extract facts about the user from this exchange.
Return ONLY a JSON array of strings. No preamble, no markdown, no code fences.
If there are no facts worth remembering, return an empty array [].

User: ${userMessage}
Assistant: ${assistantMessage}

Example output: ["User prefers TypeScript", "User is building a SaaS app"]`
  );

  const text = result.response.text().trim();

  let facts: string[];
  try {
    facts = JSON.parse(text);
  } catch {
    console.error("Failed to parse facts:", text);
    return;
  }

  if (!Array.isArray(facts) || facts.length === 0) return;

  for (const fact of facts) {
    const embedding = await embedText(fact);
        await prisma.$executeRaw`
      INSERT INTO "Memory" (id, "createdAt", text, embedding, "sourceConvId")
      VALUES (
        gen_random_uuid(),
        NOW(),
        ${fact},
        ${JSON.stringify(embedding)}::vector,
        ${conversationId}
      )
    `;

  }
}
