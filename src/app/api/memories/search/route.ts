import { NextResponse } from "next/server";
import { searchMemories } from "../../../../../lib/searchMemories";

export async function POST(request: Request) {
  const { query } = await request.json();

  if (!query || typeof query !== "string") {
    return NextResponse.json({ error: "query is required" }, { status: 400 });
  }

  const memories = await searchMemories(query);
  return NextResponse.json(memories);
}
