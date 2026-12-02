import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasUserPermission } from "@/lib/rbac";
import { getActiveUser } from "@/lib/auth-guard";
import { sendBookingConfirmationEmail } from "@/lib/email/resend";
import { getSiteContactConfig } from "@/lib/site-config";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;
    const session = await auth();

    // Cari booking berdasarkan ID atau Kode Booking
    const booking = await prisma.bookings.findFirst({
      where: {
        OR: [{ id }, { code: id }],
      },
      include: {
        villa: {
          select: {
            id: true,
            name: true,
            slug: true,
            location: true,
            checkInTime: true,
            checkOutTime: true,
          },
        },
        addons: true,
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Data booking tidak ditemukan" },
        { status: 404 }
      );
    }

    // Akses: (1) staf dengan izin booking:export, (2) pemilik booking yang login, atau
    // (3) tamu tanpa akun yang menyebut KODE booking (kode = bukti kepemilikan, sama seperti halaman /booking/[code]).
    // Mencari lewat id internal (cuid) tanpa login ditolak. Email selalu dikirim ke guestEmail milik booking itu.
    const actor = await getActiveUser();
    const isOwner = Boolean(
      actor &&
        (booking.userId === actor.id ||
          booking.guestEmail?.toLowerCase() === actor.email.toLowerCase())
    );
    const byPublicCode = id === booking.code;
    if (!(actor && hasUserPermission(actor, "booking:export")) && !isOwner && !byPublicCode) {
      return NextResponse.json({ error: "Forbidden" }, { status: actor ? 403 : 401 });
    }

    // Batas kirim ulang: 1 email / 60 detik per booking (cegah spam ke kotak masuk tamu).
    const last = await prisma.activity_logs.findFirst({
      where: { action: "SEND_BOOKING_EMAIL", entityId: booking.code },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < 60_000) {
      return NextResponse.json(
        { error: "Email baru saja dikirim. Coba lagi dalam 1 menit." },
        { status: 429 }
      );
    }

    // Ambil konfigurasi kontak situs dari database
    const siteContact = await getSiteContactConfig();

    // Kirim email konfirmasi beserta PDF lampiran melalui Resend
    const result = await sendBookingConfirmationEmail({
      siteName: siteContact.siteName,
      siteLogo: siteContact.siteLogo,
      contactPhone: siteContact.contactPhone1,
      contactEmail: siteContact.contactEmail,
      booking: {
        id: booking.id,
        code: booking.code,
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        guestPhone: booking.guestPhone,
        guestCity: booking.guestCity,
        companionType: booking.companionType,
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        guestsCount: booking.guestsCount,
        totalPrice: booking.totalPrice,
        discountAmount: booking.discountAmount,
        promoCode: booking.promoCode,
        status: booking.status,
        paymentMethod: booking.paymentMethod,
        paymentProofUrl: booking.paymentProofUrl,
        settlementProofUrl: booking.settlementProofUrl,
        settlementProofUploadedAt: booking.settlementProofUploadedAt,
        dpAmount: booking.dpAmount,
        notes: booking.notes,
        invoiceNotes: booking.invoiceNotes,
        rejectionReason: booking.rejectionReason,
        createdAt: booking.createdAt,
        addons: booking.addons.map((a) => ({
          name: a.name,
          price: a.price,
          qty: a.qty,
          subtotal: a.subtotal,
          unit: a.unit,
        })),
        villa: {
          name: booking.villa.name,
          location: booking.villa.location,
          checkInTime: booking.villa.checkInTime,
          checkOutTime: booking.villa.checkOutTime,
        },
      },
    });

    // Catat log mutasi aktivitas
    if (result.success) {
      await prisma.activity_logs.create({
        data: {
          userId: session?.user?.id || null,
          action: "SEND_BOOKING_EMAIL",
          entity: "bookings",
          entityId: booking.code,
          details: `Mengirim email konfirmasi & voucher PDF ke ${booking.guestEmail} untuk reservasi ${booking.code}`,
        },
      });
    }

    return NextResponse.json({
      success: result.success,
      message: result.message,
      simulated: result.simulated,
    });
  } catch (error: any) {
    console.error("POST booking email error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal memproses pengiriman email" },
      { status: 500 }
    );
  }
}
