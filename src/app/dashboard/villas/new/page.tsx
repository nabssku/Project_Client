import { requirePagePermission } from "@/lib/auth-guard";
import { VillaForm } from "@/components/dashboard/villas/villa-form";

export const instant = false;

export const metadata = {
  title: "Tambah Unit Villa Baru - Dashboard",
  description: "Formulir pendaftaran unit villa baru dengan galeri foto Cloudflare R2",
};

export default async function NewVillaPage() {
  // Izin dari DB (bukan role JWT): butuh villa:create
  await requirePagePermission("villa:create");

  return <VillaForm />;
}
