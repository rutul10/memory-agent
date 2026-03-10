import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";

export async function GET() {
  const memories = await prisma.$queryRaw`
    SELECT id, text, tag, "sourceConvId", "createdAt"
    FROM "Memory"
    ORDER BY "createdAt" DESC
  `;

  return NextResponse.json(memories);
}

export async function POST(request: Request) {
  const { text } = await request.json();

  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  const { embedText } = await import("../../../../lib/embeddings");
  const embedding = await embedText(text);

  await prisma.$executeRaw`
    INSERT INTO "Memory" (id, "createdAt", text, embedding)
    VALUES (
      gen_random_uuid(),
      NOW(),
      ${text},
      ${JSON.stringify(embedding)}::vector
    )
  `;

  return NextResponse.json({ success: true, text });
}
