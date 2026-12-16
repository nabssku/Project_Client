import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { uploadBufferToR2 } from "@/lib/r2";
import { isBookingExpired } from "@/lib/booking-expiration";
import { auth } from "@/lib/auth";
import { hasUserPermission } from "@/lib/rbac";
import { getActiveUser } from "@/lib/auth-guard";
import { getSiteContactConfig } from "@/lib/site-config";

export async function POST(request: Request) {
  try {
    const session = await auth();
    const actor = session?.user?.id ? await getActiveUser() : null;
    const isStaff = Boolean(actor && hasUserPermission(actor, "booking:update"));

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const bookingCode = formData.get("bookingCode") as string | null;
    const requestedProofType = (formData.get("proofType") as string | null)?.toUpperCase();
    const markAsConfirmed = formData.get("markAsConfirmed") === "true";

    if (!file) {
      return NextResponse.json({ error: "File bukti pembayaran tidak ditemukan" }, { status: 400 });
    }

    if (!bookingCode) {
      return NextResponse.json({ error: "Kode booking diperlukan" }, { status: 400 });
    }

    // Check if booking exists
    const booking = await prisma.bookings.findFirst({
      where: {
        OR: [
          { code: { equals: bookingCode.trim(), mode: "insensitive" } },
          { id: bookingCode.trim() },
        ],
      },
      include: {
        villa: {
          select: {
            checkInTime: true,
          },
        },
      },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking tidak ditemukan" }, { status: 404 });
    }

    // Check if payment deadline has expired (guests only; staff may upload anytime)
    if (!isStaff && isBookingExpired(booking.checkIn, booking.villa?.checkInTime)) {
      if (booking.status === "PENDING") {
        await prisma.bookings.update({
          where: { id: booking.id },
          data: {
            status: "CANCELLED",
            rejectionReason:
              "Dibatalkan otomatis oleh sistem: Batas waktu pembayaran telah kedaluwarsa karena telah melewati jadwal check-in.",
          },
        });
      }
      return NextResponse.json(
        {
          error:
            "Batas waktu pembayaran telah kedaluwarsa. Pesanan dibatalkan otomatis karena telah melewati batas jadwal check-in.",
        },
        { status: 400 }
      );
    }

    // Validate mime type
    const validTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!validTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Format file tidak didukung. Harap unggah foto JPG, PNG, WebP, atau dokumen PDF." },
        { status: 400 }
      );
    }

    // Max size: 10MB
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran file terlalu besar. Maksimum 10 MB." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Determine file extension
    let ext = "jpg";
    if (file.type === "image/png") ext = "png";
    else if (file.type === "image/webp") ext = "webp";
    else if (file.type === "application/pdf") ext = "pdf";

    const isSettlement =
      requestedProofType === "SETTLEMENT" ||
      ((booking.status === "DP" || booking.status === "DP_50") && requestedProofType !== "DP");

    const timestamp = Date.now();
    const sanitizedCode = booking.code.replace(/[^a-zA-Z0-9_-]/g, "");
    const key = isSettlement
      ? `proofs/${sanitizedCode}_settlement_${timestamp}.${ext}`
      : `proofs/${sanitizedCode}_${timestamp}.${ext}`;

    const publicUrl = await uploadBufferToR2(buffer, key, file.type);

    // Determine updated fields
    const updateData: any = {
      rejectionReason: null,
    };

    if (isSettlement) {
      updateData.settlementProofUrl = publicUrl;
      updateData.settlementProofUploadedAt = new Date();
      if (isStaff && markAsConfirmed) {
        updateData.status = "CONFIRMED";
      } else if (booking.status === "DP" || booking.status === "DP_50") {
        updateData.status = booking.status;
      }
    } else {
      updateData.paymentProofUrl = publicUrl;
      updateData.paymentProofUploadedAt = new Date();
      if (isStaff && markAsConfirmed) {
        updateData.status = "CONFIRMED";
      } else if (isStaff && requestedProofType === "DP") {
        updateData.status = "DP";
        if (!booking.dpAmount || booking.dpAmount <= 0) {
          updateData.dpAmount = Math.round(booking.totalPrice * 0.5);
        }
      } else if (!isStaff) {
        updateData.status = "PENDING";
      }
    }

    // Update booking with payment proof URL, timestamp, status, and clear rejection reason
    const updated = await prisma.bookings.update({
      where: { id: booking.id },
      data: updateData,
      include: {
        addons: true,
        villa: {
          select: {
            id: true,
            name: true,
            slug: true,
            location: true,
            images: true,
            checkInTime: true,
            checkOutTime: true,
          },
        },
      },
    });

    // Kirim notifikasi bukti bayar via Resend beserta PDF invoice
    const siteContact = await getSiteContactConfig();
    try {
      const { sendBookingConfirmationEmail } = await import("@/lib/email/resend");
      sendBookingConfirmationEmail({
        siteName: siteContact.siteName,
        siteLogo: siteContact.siteLogo,
        contactPhone: siteContact.contactPhone1,
        contactEmail: siteContact.contactEmail,
        booking: {
          id: updated.id,
          code: updated.code,
          guestName: updated.guestName,
          guestEmail: updated.guestEmail,
          guestPhone: updated.guestPhone,
          guestCity: updated.guestCity,
          companionType: updated.companionType,
          checkIn: updated.checkIn,
          checkOut: updated.checkOut,
          guestsCount: updated.guestsCount,
          totalPrice: updated.totalPrice,
          discountAmount: updated.discountAmount,
          promoCode: updated.promoCode,
          status: updated.status,
          paymentMethod: updated.paymentMethod,
          paymentProofUrl: updated.paymentProofUrl,
          settlementProofUrl: updated.settlementProofUrl,
          settlementProofUploadedAt: updated.settlementProofUploadedAt,
          dpAmount: updated.dpAmount,
          notes: updated.notes,
          invoiceNotes: updated.invoiceNotes,
          createdAt: updated.createdAt,
          addons: updated.addons?.map((a) => ({
            name: a.name,
            price: a.price,
            qty: a.qty,
            subtotal: a.subtotal,
            unit: a.unit,
          })),
          villa: {
            name: updated.villa.name,
            location: updated.villa.location,
            checkInTime: updated.villa.checkInTime,
            checkOutTime: updated.villa.checkOutTime,
          },
        },
      }).catch((e) => console.error("Background Resend email error on payment proof upload:", e));
    } catch (err) {
      console.warn("Could not trigger booking email on proof upload:", err);
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      booking: updated,
      siteName: siteContact.siteName,
      contactPhone: siteContact.contactPhone1,
      proofType: isSettlement ? "SETTLEMENT" : "PAYMENT",
      message: `Bukti pembayaran berhasil diunggah! Tim ${siteContact.siteName} akan segera memverifikasi pesanan Anda.`,
    });
  } catch (error: any) {
    console.error("Payment proof upload error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengunggah bukti pembayaran" },
      { status: 500 }
    );
  }
}
