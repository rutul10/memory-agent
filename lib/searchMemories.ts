import { prisma } from "./prisma";
import { embedText } from "./embeddings";

type MemoryResult = {
  id: string;
  text: string;
  tag: string | null;
};

export async function searchMemories(query: string, limit = 5): Promise<MemoryResult[]> {
  const queryEmbedding = await embedText(query);

  const memories = await prisma.$queryRaw<MemoryResult[]>`
    SELECT id, text, tag
    FROM "Memory"
    ORDER BY embedding <-> ${JSON.stringify(queryEmbedding)}::vector
    LIMIT ${limit}
  `;

  return memories;
}
