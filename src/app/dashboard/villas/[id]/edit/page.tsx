import { requirePagePermission } from "@/lib/auth-guard";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { VillaForm } from "@/components/dashboard/villas/villa-form";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const villa = await prisma.villas.findUnique({
    where: { id },
    select: { name: true },
  });

  return {
    title: villa ? `Edit ${villa.name} - Dashboard` : "Edit Villa - Dashboard",
  };
}

export default async function EditVillaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Izin dari DB (bukan role JWT): butuh villa:update
  await requirePagePermission("villa:update");

  const { id } = await params;
  const villa = await prisma.villas.findUnique({
    where: { id },
  });

  if (!villa) {
    notFound();
  }

  return (
    <VillaForm
      initialData={{
        id: villa.id,
        name: villa.name,
        slug: villa.slug,
        description: villa.description,
        pricePerNight: villa.pricePerNight,
        priceWeekend: villa.priceWeekend,
        capacity: villa.capacity,
        bedrooms: villa.bedrooms,
        bathrooms: villa.bathrooms,
        location: villa.location,
        amenities: villa.amenities,
        images: villa.images,
        rules: villa.rules,
        checkInTime: villa.checkInTime,
        checkOutTime: villa.checkOutTime,
        mapEmbed: villa.mapEmbed,
        isFeatured: villa.isFeatured,
        status: villa.status,
      }}
    />
  );
}
