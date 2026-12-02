import { prisma } from "@/lib/prisma";
import { hasUserPermission } from "@/lib/rbac";
import type { Role } from "@prisma/client";

/**
 * Pengaman anti-kunci-total: setelah sebuah perubahan, minimal SATU ADMIN aktif harus tetap
 * memegang user:update (kelola pengguna & izin). Dipanggil SEBELUM menyimpan perubahan.
 *
 * @param targetUserId  akun yang akan diubah/dinonaktifkan/dihapus
 * @param after         keadaan akun itu SETELAH perubahan, atau null bila dihapus
 * @returns true bila perubahan akan membuat tidak ada lagi ADMIN pengelola
 */
export async function wouldLockOutAdmins(
  targetUserId: string,
  after: { role: Role; isActive: boolean; permissions: string[] } | null
): Promise<boolean> {
  // Hanya relevan bila perubahan menyentuh akun ADMIN (sekarang ADMIN, atau akan jadi ADMIN).
  const current = await prisma.users.findUnique({ where: { id: targetUserId }, select: { role: true } });
  if (current?.role !== "ADMIN" && after?.role !== "ADMIN") return false;

  const others = await prisma.users.findMany({
    where: { role: "ADMIN", isActive: true, NOT: { id: targetUserId } },
    select: { role: true, permissions: true },
  });
  const otherManagers = others.some((u) => hasUserPermission(u, "user:update"));
  if (otherManagers) return false;
  const targetStillManages = Boolean(
    after && after.role === "ADMIN" && after.isActive && hasUserPermission(after, "user:update")
  );
  return !targetStillManages;
}

export const LOCKOUT_MESSAGE =
  "Perubahan ditolak: minimal satu Administrator aktif harus tetap memiliki izin 'Kelola Profil & RBAC' (user:update). " +
  "Beri izin itu ke Administrator lain terlebih dahulu.";
