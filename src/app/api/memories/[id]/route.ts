import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/prisma";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  await prisma.$executeRaw`DELETE FROM "Memory" WHERE id = ${id}`;

  return NextResponse.json({ success: true });
}
