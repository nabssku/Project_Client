import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiPermission } from "@/lib/auth-guard";

export async function GET() {
  await connection();
  try {
    const authCheck = await requireApiPermission("booking:create");
    if (!authCheck.success) return authCheck.response;

    const now = new Date();

    const promos = await prisma.promos.findMany({
      where: {
        isActive: true,
        validFrom: { lte: now },
        validUntil: { gte: now },
      },
      orderBy: { validUntil: "asc" },
      select: {
        id: true,
        code: true,
        title: true,
        discountPercent: true,
        validFrom: true,
        validUntil: true,
      },
    });

    return NextResponse.json({
      success: true,
      promos,
    });
  } catch (error) {
    console.error(
      "GET /api/promos/active error:",
      error instanceof Error ? error.message : error
    );
    return NextResponse.json(
      { error: "Gagal memuat daftar promo" },
      { status: 500 }
    );
  }
}
