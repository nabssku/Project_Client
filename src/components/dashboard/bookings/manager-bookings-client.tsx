"use client";

import React, { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { format, parseISO, subDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { formatIDR, calculateStayBreakdown } from "@/lib/pricing";
import { formatWhatsAppInput, normalizeWhatsAppPhone } from "@/lib/utils";
import {
  CalendarDays,
  Search,
  Filter,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  X,
  ExternalLink,
  MessageCircle,
  Loader2,
  Copy,
  ChevronRight,
  ChevronDown,
  UserCheck,
  Building,
  Check,
  MoreVertical,
  Download,
  Edit3,
  CheckCheck,
  FileText,
  Trash2,
  Share2,
  CreditCard,
  Mail,
  Package,
  XCircle,
  MessageSquare,
  ShieldCheck,
  UploadCloud,
  FileCheck,
} from "lucide-react";
import { BankAccountsManagerModal } from "@/components/dashboard/settings/bank-accounts-manager-modal";
import { downloadBookingPDF } from "@/lib/booking-pdf";
import { normalizeMediaUrl } from "@/lib/media";

interface VillaOption {
  id: string;
  name: string;
  slug: string;
  pricePerNight: number;
  priceWeekend?: number | null;
  dailyRates?: any;
  customPrices?: any;
  capacity: number;
}

interface BookingItem {
  id: string;
  code: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  guestCity?: string | null;
  companionType?: string | null;
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  totalPrice: number;
  discountAmount: number;
  promoCode?: string | null;
  status: "PENDING" | "DP" | "DP_50" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED";
  paymentMethod: string;
  paymentProofUrl?: string | null;
  paymentProofUploadedAt?: string | null;
  settlementProofUrl?: string | null;
  settlementProofUploadedAt?: string | null;
  dpAmount?: number | null;
  notes?: string | null;
  adminNotes?: string | null;
  invoiceNotes?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  addons?: Array<{
    id: string;
    name: string;
    price: number;
    qty: number;
    subtotal: number;
    unit: string;
  }>;
  villa: {
    id: string;
    name: string;
    slug: string;
    checkInTime?: string;
    checkOutTime?: string;
  };
}

interface ManagerBookingsClientProps {
  initialBookings: BookingItem[];
  villas: VillaOption[];
  userRole: string;
  siteName?: string;
  siteLogo?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
}

export function ManagerBookingsClient({
  initialBookings,
  villas,
  userRole,
  siteName = "Villa",
  siteLogo = "/logo.png",
  contactPhone,
  contactEmail,
}: ManagerBookingsClientProps) {
  const [bookings, setBookings] = useState<BookingItem[]>(initialBookings);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [villaFilter, setVillaFilter] = useState<string>("ALL");

  // Proof Modal
  const [selectedProofBooking, setSelectedProofBooking] =
    useState<BookingItem | null>(null);

  // Status Change Modal
  const [statusModal, setStatusModal] = useState<{
    isOpen: boolean;
    booking: BookingItem | null;
    targetStatus: BookingItem["status"];
    adminNotes: string;
    invoiceNotes: string;
    rejectionReason: string;
    dpAmount: string;
  }>({
    isOpen: false,
    booking: null,
    targetStatus: "CONFIRMED",
    adminNotes: "",
    invoiceNotes: "",
    rejectionReason: "",
    dpAmount: "",
  });

  // Invoice Customization & Download Modal
  const [invoiceModal, setInvoiceModal] = useState<{
    isOpen: boolean;
    booking: BookingItem | null;
    customNotes: string;
    saveToBooking: boolean;
    downloading: boolean;
  }>({
    isOpen: false,
    booking: null,
    customNotes: "",
    saveToBooking: true,
    downloading: false,
  });

  // Action Menu Dropdown state (stores booking id)
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);

  // Expandable Add-ons in Table state (keeps table row height clean)
  const [expandedAddonIds, setExpandedAddonIds] = useState<Set<string>>(new Set());
  const toggleExpandAddons = (id: string) => {
    setExpandedAddonIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Download loading state
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);

  // Bank Accounts Settings Modal
  const [bankModalOpen, setBankModalOpen] = useState(false);

  // Reject Payment Proof Modal state
  const [rejectModal, setRejectModal] = useState<{
    isOpen: boolean;
    booking: BookingItem | null;
    reason: string;
  }>({
    isOpen: false,
    booking: null,
    reason: "",
  });

  // Direct Booking Modal
  const [directBookingOpen, setDirectBookingOpen] = useState(false);
  const [creatingDirect, setCreatingDirect] = useState(false);
  const [directVillaId, setDirectVillaId] = useState(villas[0]?.id || "");
  const [directCheckIn, setDirectCheckIn] = useState("");
  const [directCheckOut, setDirectCheckOut] = useState("");
  const [directGuestName, setDirectGuestName] = useState("");
  const [directGuestEmail, setDirectGuestEmail] = useState("");
  const [directGuestPhone, setDirectGuestPhone] = useState("");
  const [directGuestCity, setDirectGuestCity] = useState("");
  const [directGuestsCount, setDirectGuestsCount] = useState(2);
  const [directStatus, setDirectStatus] = useState<"CONFIRMED" | "DP" | "PENDING">(
    "CONFIRMED"
  );
  const [directDpAmount, setDirectDpAmount] = useState("");
  const [directGuestNotes, setDirectGuestNotes] = useState("");
  const [directAdminNotes, setDirectAdminNotes] = useState("");
  const [directProofFile, setDirectProofFile] = useState<File | null>(null);
  const [directError, setDirectError] = useState("");
  const [createdDirectCode, setCreatedDirectCode] = useState<string | null>(
    null
  );
  const [directPromos, setDirectPromos] = useState<
    Array<{
      id: string;
      code: string;
      title: string;
      discountPercent: number;
      validFrom: string;
      validUntil: string;
    }>
  >([]);
  const [directPromosLoading, setDirectPromosLoading] = useState(false);
  const [directPromosError, setDirectPromosError] = useState("");
  const [directPromoCode, setDirectPromoCode] = useState("");

  // Manager Settlement Upload Modal
  const [settlementModal, setSettlementModal] = useState<{
    isOpen: boolean;
    booking: BookingItem | null;
    file: File | null;
    markConfirmed: boolean;
    uploading: boolean;
    error: string;
  }>({
    isOpen: false,
    booking: null,
    file: null,
    markConfirmed: true,
    uploading: false,
    error: "",
  });

  const selectedDirectVilla = useMemo(
    () => villas.find((v) => v.id === directVillaId) || villas[0],
    [villas, directVillaId]
  );

  const directPricingBreakdown = useMemo(() => {
    if (!selectedDirectVilla || !directCheckIn || !directCheckOut) return null;
    try {
      const checkIn = parseISO(directCheckIn);
      const checkOut = parseISO(directCheckOut);
      if (checkOut <= checkIn) return null;
      return calculateStayBreakdown(selectedDirectVilla, checkIn, checkOut);
    } catch (err) {
      return null;
    }
  }, [selectedDirectVilla, directCheckIn, directCheckOut]);

  // Muat daftar promo aktif saat modal Direct Order dibuka
  const loadDirectPromos = React.useCallback(async () => {
    setDirectPromosLoading(true);
    setDirectPromosError("");
    try {
      const res = await fetch("/api/promos/active");
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memuat daftar promo");
      }
      setDirectPromos(Array.isArray(data.promos) ? data.promos : []);
    } catch (err) {
      setDirectPromos([]);
      setDirectPromosError(
        err instanceof Error ? err.message : "Gagal memuat daftar promo"
      );
    } finally {
      setDirectPromosLoading(false);
    }
  }, []);

  useEffect(() => {
    if (directBookingOpen && directPromos.length === 0 && !directPromosLoading) {
      loadDirectPromos();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directBookingOpen]);

  const directPromo = useMemo(
    () => directPromos.find((p) => p.code === directPromoCode) || null,
    [directPromos, directPromoCode]
  );

  const directDiscount = useMemo(
    () =>
      directPromo && directPricingBreakdown
        ? Math.round((directPricingBreakdown.subtotal * directPromo.discountPercent) / 100)
        : 0,
    [directPromo, directPricingBreakdown]
  );

  const directTotal = useMemo(
    () => Math.max(0, (directPricingBreakdown?.subtotal || 0) - directDiscount),
    [directPricingBreakdown, directDiscount]
  );

  // Status update loading state
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Copy toast state
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const copyBookingSummary = (b: BookingItem) => {
    const summary = `*Reservasi ${siteName}*
Kode Booking: ${b.code}
Villa: ${b.villa.name}
Nama Tamu: ${b.guestName}
WhatsApp: ${b.guestPhone}
Menginap: ${format(parseISO(b.checkIn), "d MMM yyyy", { locale: localeId })} s/d ${format(parseISO(b.checkOut), "d MMM yyyy", { locale: localeId })}
Tamu: ${b.guestsCount} orang
Total Biaya: ${formatIDR(b.totalPrice)}
Metode: ${b.paymentMethod}
Status: ${b.status}`;
    navigator.clipboard.writeText(summary);
    setOpenActionMenuId(null);
    alert("Ringkasan pesanan berhasil disalin ke clipboard!");
  };

  // Unduh Dokumen PDF Resmi (Invoice & Voucher Menginap)
  const handleDownloadPDF = async (
    b: BookingItem,
    overrideInvoiceNotes?: string | null
  ) => {
    try {
      await downloadBookingPDF(
        {
          id: b.id,
          code: b.code,
          guestName: b.guestName,
          guestEmail: b.guestEmail,
          guestPhone: b.guestPhone,
          guestCity: b.guestCity,
          companionType: b.companionType,
          checkIn: b.checkIn,
          checkOut: b.checkOut,
          guestsCount: b.guestsCount,
          totalPrice: b.totalPrice,
          discountAmount: b.discountAmount,
          promoCode: b.promoCode,
          status: b.status,
          paymentMethod: b.paymentMethod,
          paymentProofUrl: b.paymentProofUrl,
          settlementProofUrl: b.settlementProofUrl,
          settlementProofUploadedAt: b.settlementProofUploadedAt,
          dpAmount: b.dpAmount,
          notes: b.notes,
          invoiceNotes:
            overrideInvoiceNotes !== undefined
              ? overrideInvoiceNotes
              : b.invoiceNotes,
          rejectionReason: b.rejectionReason,
          createdAt: b.createdAt,
          addons: b.addons?.map((a) => ({
            name: a.name,
            price: a.price,
            qty: a.qty,
            subtotal: a.subtotal,
            unit: a.unit,
          })),
          villa: {
            name: b.villa.name,
            checkInTime: b.villa.checkInTime,
            checkOutTime: b.villa.checkOutTime,
          },
        },
        siteName,
        siteLogo,
        contactPhone,
        contactEmail
      );
    } catch (err) {
      console.error("Gagal mengunduh dokumen PDF:", err);
      alert("Gagal mengunduh dokumen PDF.");
    }
  };

  // Buka Modal Kustomisasi & Unduh Invoice PDF
  const openInvoiceModal = (b: BookingItem) => {
    setOpenActionMenuId(null);
    setInvoiceModal({
      isOpen: true,
      booking: b,
      customNotes: b.invoiceNotes || "",
      saveToBooking: true,
      downloading: false,
    });
  };

  // Simpan Catatan Kustom (opsional) lalu Unduh Invoice PDF
  const handleConfirmDownloadInvoice = async () => {
    if (!invoiceModal.booking) return;
    const targetBooking = invoiceModal.booking;
    const trimmedCustomNotes = invoiceModal.customNotes.trim();
    const normalizedNotes = trimmedCustomNotes || null;

    setInvoiceModal((prev) => ({ ...prev, downloading: true }));
    try {
      if (
        invoiceModal.saveToBooking &&
        normalizedNotes !== (targetBooking.invoiceNotes || null)
      ) {
        const res = await fetch(`/api/bookings/${targetBooking.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invoiceNotes: normalizedNotes }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Gagal menyimpan catatan invoice");
        }
        setBookings((prev) =>
          prev.map((item) =>
            item.id === targetBooking.id
              ? { ...item, invoiceNotes: normalizedNotes }
              : item
          )
        );
        if (selectedProofBooking?.id === targetBooking.id) {
          setSelectedProofBooking((prev) =>
            prev ? { ...prev, invoiceNotes: normalizedNotes } : null
          );
        }
      }

      await handleDownloadPDF(targetBooking, normalizedNotes);
      setInvoiceModal((prev) => ({ ...prev, isOpen: false }));
    } catch (err: any) {
      alert(err.message || "Gagal mengunduh invoice PDF");
    } finally {
      setInvoiceModal((prev) => ({ ...prev, downloading: false }));
    }
  };

  // Kirim Ulang Email Konfirmasi & Voucher via Resend
  const [sendingEmailCode, setSendingEmailCode] = useState<string | null>(null);
  const handleSendEmail = async (b: BookingItem) => {
    try {
      setSendingEmailCode(b.code);
      const res = await fetch(`/api/bookings/${b.code}/email`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim email konfirmasi");
      alert(data.message || `Email voucher dan invoice PDF berhasil dikirim ke ${b.guestEmail}!`);
    } catch (err: any) {
      alert(err.message || "Gagal mengirim email voucher.");
    } finally {
      setSendingEmailCode(null);
    }
  };

  // Metrics
  const metrics = useMemo(() => {
    const total = bookings.length;
    const pending = bookings.filter((b) => b.status === "PENDING").length;
    const dp = bookings.filter((b) => b.status === "DP" || b.status === "DP_50").length;
    const confirmed = bookings.filter((b) => b.status === "CONFIRMED").length;
    const checkedIn = bookings.filter((b) => b.status === "CHECKED_IN").length;
    const completed = bookings.filter((b) => b.status === "COMPLETED").length;
    return { total, pending, dp, dp50: dp, confirmed, checkedIn, completed };
  }, [bookings]);

  // Filtered Bookings
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // Status
      if (statusFilter !== "ALL") {
        if (statusFilter === "DP" || statusFilter === "DP_50") {
          if (b.status !== "DP" && b.status !== "DP_50") return false;
        } else if (b.status !== statusFilter) {
          return false;
        }
      }
      // Villa
      if (villaFilter !== "ALL" && b.villa.id !== villaFilter) return false;
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = b.code.toLowerCase().includes(q);
        const matchName = b.guestName.toLowerCase().includes(q);
        const matchEmail = b.guestEmail.toLowerCase().includes(q);
        const matchPhone = b.guestPhone.includes(q);
        const matchVilla = b.villa.name.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchEmail && !matchPhone && !matchVilla)
          return false;
      }
      return true;
    });
  }, [bookings, statusFilter, villaFilter, searchQuery]);

  // Update Booking Status Handler
  const handleUpdateStatus = async (
    bookingId: string,
    newStatus: BookingItem["status"],
    adminNotes?: string | null,
    rejectionReason?: string | null,
    dpAmount?: number,
    invoiceNotes?: string | null
  ) => {
    setUpdatingId(bookingId);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newStatus,
          adminNotes,
          invoiceNotes,
          rejectionReason,
          dpAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memperbarui status");
      }

      const updatedDp = dpAmount !== undefined ? dpAmount : (data.booking?.dpAmount ?? undefined);

      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                status: newStatus,
                dpAmount: updatedDp !== undefined ? updatedDp : b.dpAmount,
                adminNotes: adminNotes !== undefined ? (adminNotes?.trim() || null) : b.adminNotes,
                invoiceNotes: invoiceNotes !== undefined ? (invoiceNotes?.trim() || null) : b.invoiceNotes,
                rejectionReason:
                  newStatus === "CANCELLED"
                    ? rejectionReason || adminNotes || b.rejectionReason
                    : null,
              }
            : b
        )
      );

      if (selectedProofBooking?.id === bookingId) {
        setSelectedProofBooking((prev) =>
          prev
            ? {
                ...prev,
                status: newStatus,
                dpAmount: updatedDp !== undefined ? updatedDp : prev.dpAmount,
                adminNotes: adminNotes !== undefined ? (adminNotes?.trim() || null) : prev.adminNotes,
                invoiceNotes: invoiceNotes !== undefined ? (invoiceNotes?.trim() || null) : prev.invoiceNotes,
                rejectionReason:
                  newStatus === "CANCELLED"
                    ? rejectionReason || adminNotes || prev.rejectionReason
                    : null,
              }
            : null
        );
      }
      if (statusModal.isOpen && statusModal.booking?.id === bookingId) {
        setStatusModal((prev) => ({ ...prev, isOpen: false }));
      }
      if (rejectModal.isOpen && rejectModal.booking?.id === bookingId) {
        setRejectModal({ isOpen: false, booking: null, reason: "" });
      }
    } catch (err: any) {
      alert(err.message || "Gagal memperbarui status");
    } finally {
      setUpdatingId(null);
    }
  };

  // Open Status Modal helper
  const openStatusModal = (
    booking: BookingItem,
    defaultStatus?: BookingItem["status"]
  ) => {
    setOpenActionMenuId(null);
    const initialDp = booking.dpAmount && booking.dpAmount > 0
      ? String(booking.dpAmount)
      : String(Math.round(booking.totalPrice * 0.5));
    setStatusModal({
      isOpen: true,
      booking,
      targetStatus: defaultStatus || booking.status,
      adminNotes: booking.adminNotes || "",
      invoiceNotes: booking.invoiceNotes || "",
      rejectionReason: booking.rejectionReason || "",
      dpAmount: initialDp,
    });
  };

  // Handle Download Transfer Proof
  const handleDownloadProof = async (url: string, code: string) => {
    const targetUrl = normalizeMediaUrl(url);
    setDownloadingCode(code);
    try {
      const cleanUrl = targetUrl.split("?")[0];
      const ext = cleanUrl.split(".").pop() || "jpg";
      const filename = `${code}-bukti-transfer.${ext}`;

      const response = await fetch(targetUrl);
      if (!response.ok) throw new Error("Gagal mengambil file gambar bukti");
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.warn("Direct blob download failed, opening in new tab:", err);
      window.open(targetUrl, "_blank");
    } finally {
      setDownloadingCode(null);
    }
  };

  // Submit Direct Booking
  const closeDirectBookingModal = () => {
    setDirectPromoCode("");
    setDirectBookingOpen(false);
  };

  const handleCreateDirectBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirectError("");
    setCreatingDirect(true);

    try {
      const numDp =
        directStatus === "DP" || (directStatus as string) === "DP_50"
          ? parseInt(directDpAmount) ||
            (directPricingBreakdown
              ? Math.round(directTotal * 0.5)
              : undefined)
          : undefined;

      const normalizedDirectPhone = normalizeWhatsAppPhone(directGuestPhone);
      const payload = {
        villaId: directVillaId,
        checkIn: directCheckIn,
        checkOut: directCheckOut,
        guestsCount: directGuestsCount,
        guestName: directGuestName.trim(),
        guestEmail: directGuestEmail.trim().toLowerCase(),
        guestPhone: normalizedDirectPhone,
        guestCity: directGuestCity.trim() || undefined,
        notes: directGuestNotes.trim() || undefined,
        adminNotes: directAdminNotes.trim() || undefined,
        directBookingStatus: directStatus,
        dpAmount: numDp,
        promoCode: directPromoCode || undefined,
      };

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal membuat booking langsung");
      }

      let finalBooking = data.booking;

      // If proof file attached, upload it directly
      if (directProofFile) {
        try {
          const uploadFormData = new FormData();
          uploadFormData.append("file", directProofFile);
          uploadFormData.append("bookingCode", data.booking.code);
          uploadFormData.append(
            "proofType",
            directStatus === "DP" || (directStatus as string) === "DP_50" ? "DP" : "FULL"
          );
          if (directStatus === "CONFIRMED") {
            uploadFormData.append("markAsConfirmed", "true");
          }

          const uploadRes = await fetch("/api/upload/payment-proof", {
            method: "POST",
            body: uploadFormData,
          });
          const uploadData = await uploadRes.json();
          if (uploadRes.ok && uploadData.booking) {
            finalBooking = {
              ...finalBooking,
              ...uploadData.booking,
            };
          }
        } catch (uploadErr) {
          console.warn(
            "Failed to upload proof during direct booking creation:",
            uploadErr
          );
        }
      }

      setCreatedDirectCode(finalBooking.code);
      setBookings((prev) => [finalBooking, ...prev]);
    } catch (err: any) {
      setDirectError(err.message || "Gagal membuat booking langsung");
    } finally {
      setCreatingDirect(false);
    }
  };

  // Upload Settlement Proof Handler (Manager)
  const handleUploadSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlementModal.booking || !settlementModal.file) {
      setSettlementModal((prev) => ({
        ...prev,
        error: "Silakan pilih file bukti transfer pelunasan",
      }));
      return;
    }

    setSettlementModal((prev) => ({ ...prev, uploading: true, error: "" }));

    try {
      const formData = new FormData();
      formData.append("file", settlementModal.file);
      formData.append("bookingCode", settlementModal.booking.code);
      formData.append("proofType", "SETTLEMENT");
      if (settlementModal.markConfirmed) {
        formData.append("markAsConfirmed", "true");
      }

      const res = await fetch("/api/upload/payment-proof", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal mengunggah bukti pelunasan");
      }

      const updated = data.booking;
      setBookings((prev) =>
        prev.map((b) =>
          b.id === settlementModal.booking?.id ? { ...b, ...updated } : b
        )
      );

      if (selectedProofBooking?.id === settlementModal.booking.id) {
        setSelectedProofBooking((prev) =>
          prev ? { ...prev, ...updated } : null
        );
      }

      setSettlementModal({
        isOpen: false,
        booking: null,
        file: null,
        markConfirmed: true,
        uploading: false,
        error: "",
      });
      alert(
        "Bukti pelunasan berhasil diunggah" +
          (settlementModal.markConfirmed
            ? " dan status pesanan telah diubah menjadi Terkonfirmasi (LUNAS)!"
            : "!")
      );
    } catch (err: any) {
      setSettlementModal((prev) => ({
        ...prev,
        error: err.message || "Gagal mengunggah bukti pelunasan",
      }));
    } finally {
      setSettlementModal((prev) => ({ ...prev, uploading: false }));
    }
  };

  const getStatusBadge = (status: BookingItem["status"], isInteractive = false) => {
    const baseClasses =
      "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all select-none";

    switch (status) {
      case "CONFIRMED":
        return (
          <span
            className={`${baseClasses} bg-emerald-100 text-emerald-800 ${
              isInteractive ? "hover:bg-emerald-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Terkonfirmasi</span>
          </span>
        );
      case "DP":
      case "DP_50":
        return (
          <span
            className={`${baseClasses} bg-sky-100 text-sky-800 ${
              isInteractive ? "hover:bg-sky-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>DP Terkonfirmasi</span>
          </span>
        );
      case "CHECKED_IN":
        return (
          <span
            className={`${baseClasses} bg-blue-100 text-blue-800 ${
              isInteractive ? "hover:bg-blue-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <Building className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Check-In</span>
          </span>
        );
      case "COMPLETED":
        return (
          <span
            className={`${baseClasses} bg-purple-100 text-purple-800 ${
              isInteractive ? "hover:bg-purple-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5 text-purple-600 shrink-0" />
            <span>Selesai</span>
          </span>
        );
      case "CANCELLED":
        return (
          <span
            className={`${baseClasses} bg-rose-100 text-rose-800 ${
              isInteractive ? "hover:bg-rose-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <X className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span>Dibatalkan</span>
          </span>
        );
      default:
        return (
          <span
            className={`${baseClasses} bg-amber-100 text-amber-800 ${
              isInteractive ? "hover:bg-amber-200 cursor-pointer shadow-xs" : ""
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-pulse" />
            <span>Menunggu Verifikasi</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display text-primary">
            Manajemen Reservasi & Booking
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Kelola operasional reservasi, verifikasi bukti pembayaran, dan buat booking langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setCreatedDirectCode(null);
              setDirectError("");
              setDirectBookingOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-accent text-white font-semibold text-xs sm:text-sm hover:bg-accent-light transition-all shadow-md shadow-accent/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Buat Booking Langsung</span>
          </button>
        </div>
      </div>

      {/* Operational Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-gray-100 shadow-xs">
          <span className="text-xs text-gray-400 font-medium">Total Pesanan</span>
          <p className="text-xl sm:text-2xl font-bold text-primary mt-1">
            {metrics.total}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-amber-200/60 shadow-xs bg-amber-50/20">
          <div className="flex items-center justify-between">
            <span className="text-xs text-amber-800 font-medium">Perlu Verifikasi</span>
            {metrics.pending > 0 && (
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            )}
          </div>
          <p className="text-xl sm:text-2xl font-bold text-amber-700 mt-1">
            {metrics.pending}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-sky-200/70 shadow-xs bg-sky-50/20">
          <span className="text-xs text-sky-800 font-medium">DP (H-1)</span>
          <p className="text-xl sm:text-2xl font-bold text-sky-700 mt-1">
            {metrics.dp50}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-gray-100 shadow-xs">
          <span className="text-xs text-gray-400 font-medium">Terkonfirmasi</span>
          <p className="text-xl sm:text-2xl font-bold text-emerald-600 mt-1">
            {metrics.confirmed}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-gray-100 shadow-xs">
          <span className="text-xs text-gray-400 font-medium">Sedang Menginap</span>
          <p className="text-xl sm:text-2xl font-bold text-blue-600 mt-1">
            {metrics.checkedIn}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {[
            { id: "ALL", label: "Semua" },
            { id: "PENDING", label: `Menunggu (${metrics.pending})` },
            { id: "DP", label: `DP (${metrics.dp})` },
            { id: "CONFIRMED", label: "Terkonfirmasi" },
            { id: "CHECKED_IN", label: "Check-In" },
            { id: "COMPLETED", label: "Selesai" },
            { id: "CANCELLED", label: "Dibatalkan" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-primary text-white"
                  : "bg-gray-100/80 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Villa & Keyword Filter */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={villaFilter}
            onChange={(e) => setVillaFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white text-gray-700 focus:outline-none"
          >
            <option value="ALL">Semua Villa</option>
            {villas.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <div className="relative flex-1 md:w-60">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Cari kode / nama / WA..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto min-h-[300px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#faf9f5] border-b border-gray-100 text-gray-500 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3.5 px-4">Kode & Tanggal</th>
                <th className="py-3.5 px-4">Tamu</th>
                <th className="py-3.5 px-4">Villa</th>
                <th className="py-3.5 px-4">Menginap</th>
                <th className="py-3.5 px-4">Total & Metode</th>
                <th className="py-3.5 px-4">Bukti Bayar</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Tombol Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredBookings.length > 0 ? (
                filteredBookings.map((b) => {
                  const checkInDate = parseISO(b.checkIn);
                  const checkOutDate = parseISO(b.checkOut);
                  const isMenuOpen = openActionMenuId === b.id;

                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-gray-50/60 transition-colors relative"
                    >
                      {/* Code */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-primary">
                            {b.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyCode(b.code)}
                            className="text-gray-400 hover:text-accent transition-colors cursor-pointer"
                            title="Salin Kode Booking"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                        {copiedCode === b.code && (
                          <span className="text-[10px] text-emerald-600 font-semibold block animate-fade-in">
                            Tersalin!
                          </span>
                        )}
                        <span className="text-[11px] text-gray-400 block mt-0.5">
                          {format(parseISO(b.createdAt), "d MMM, HH:mm", {
                            locale: localeId,
                          })}
                        </span>
                      </td>

                      {/* Guest */}
                      <td className="py-3.5 px-4 max-w-[210px]">
                        <span className="font-semibold text-gray-900 block truncate">
                          {b.guestName}
                        </span>
                        <a
                          href={`https://wa.me/${normalizeWhatsAppPhone(b.guestPhone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 hover:text-emerald-800 hover:underline inline-flex items-center gap-1 mt-0.5 font-medium"
                          title="Chat via WhatsApp"
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          <span>{normalizeWhatsAppPhone(b.guestPhone)}</span>
                        </a>
                        {b.guestCity && (
                          <span className="text-[10px] text-gray-400 block truncate">
                            {b.guestCity} {b.companionType ? `• ${b.companionType}` : ""}
                          </span>
                        )}
                        {/* Catatan dari Pembeli / Tamu */}
                        {b.notes && (
                          <div className="mt-1.5 p-1.5 rounded-lg bg-amber-50/90 border border-amber-200/70 text-[10px] text-amber-900 leading-tight">
                            <span className="font-bold flex items-center gap-1 text-amber-800">
                              <MessageSquare className="w-2.5 h-2.5 shrink-0" />
                              Catatan Pembeli:
                            </span>
                            <span className="line-clamp-2 italic mt-0.5">&ldquo;{b.notes}&rdquo;</span>
                          </div>
                        )}
                        {/* Catatan Internal dari Admin / Manajer */}
                        {b.adminNotes && (
                          <div className="mt-1.5 p-1.5 rounded-lg bg-indigo-50/90 border border-indigo-200/70 text-[10px] text-indigo-900 leading-tight">
                            <span className="font-bold flex items-center gap-1 text-indigo-800">
                              <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                              Catatan Admin:
                            </span>
                            <span className="line-clamp-2 mt-0.5">{b.adminNotes}</span>
                          </div>
                        )}
                        {/* Catatan Kustom Invoice PDF */}
                        {b.invoiceNotes && (
                          <div className="mt-1.5 p-1.5 rounded-lg bg-emerald-50/80 border border-emerald-200/70 text-[10px] text-emerald-900 leading-tight">
                            <span className="font-bold flex items-center gap-1 text-emerald-800">
                              <FileText className="w-2.5 h-2.5 shrink-0" />
                              Catatan Invoice:
                            </span>
                            <span className="line-clamp-2 mt-0.5">{b.invoiceNotes}</span>
                          </div>
                        )}
                        {/* Rejection Reason if Cancelled */}
                        {b.status === "CANCELLED" && b.rejectionReason && (
                          <div className="mt-1.5 p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-[10px] text-rose-800 leading-tight">
                            <span className="font-bold block text-rose-900">Alasan Ditolak:</span>
                            <span className="line-clamp-2 mt-0.5">{b.rejectionReason}</span>
                          </div>
                        )}
                      </td>

                      {/* Villa & Addons */}
                      <td className="py-3.5 px-4 font-medium text-gray-800 max-w-[220px]">
                        <span className="block font-semibold truncate">{b.villa.name}</span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-gray-400">
                            {b.guestsCount} Tamu
                          </span>
                          {b.addons && b.addons.length > 0 && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-accent/15 text-accent text-[10px] font-bold cursor-default"
                              title={b.addons
                                .map((a) => `• ${a.name}: ${a.qty} ${a.unit}`)
                                .join("\n")}
                            >
                              <Package className="w-2.5 h-2.5" />
                              <span>
                                {b.addons.reduce((sum, a) => sum + a.qty, 0)} Pcs ({b.addons.length} Item)
                              </span>
                            </span>
                          )}
                        </div>

                        {/* Add-on items display (compact & anti-clutter) */}
                        {b.addons && b.addons.length > 0 && (
                          <div className="mt-1 text-[10px] space-y-0.5">
                            {/* Always show the first item */}
                            <div
                              className="text-slate-600 truncate flex items-center justify-between gap-1"
                              title={`${b.addons[0].name} (${b.addons[0].qty} ${b.addons[0].unit})`}
                            >
                              <span className="truncate">• {b.addons[0].name}</span>
                              <span className="font-bold text-accent shrink-0">
                                {b.addons[0].qty} {b.addons[0].unit}
                              </span>
                            </div>

                            {/* If more than 1 item, provide a 1-click expander */}
                            {b.addons.length > 1 && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => toggleExpandAddons(b.id)}
                                  className="text-accent hover:text-accent-dark font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer transition-colors py-0.5"
                                >
                                  <span>
                                    {expandedAddonIds.has(b.id)
                                      ? "Tutup rincian"
                                      : `+${b.addons.length - 1} item lainnya`}
                                  </span>
                                  <ChevronDown
                                    className={`w-2.5 h-2.5 transition-transform duration-200 ${
                                      expandedAddonIds.has(b.id) ? "rotate-180" : ""
                                    }`}
                                  />
                                </button>

                                {expandedAddonIds.has(b.id) && (
                                  <div className="mt-1 p-1.5 rounded-lg bg-slate-50 border border-slate-200/60 space-y-0.5 animate-fade-in shadow-2xs">
                                    {b.addons.slice(1).map((a) => (
                                      <div
                                        key={a.id}
                                        className="flex justify-between items-center text-slate-700"
                                      >
                                        <span className="truncate pr-1">• {a.name}</span>
                                        <span className="font-bold text-accent shrink-0">
                                          {a.qty} {a.unit}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Stay Dates */}
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-gray-800 block">
                          {format(checkInDate, "d MMM", { locale: localeId })} -{" "}
                          {format(checkOutDate, "d MMM yyyy", { locale: localeId })}
                        </span>
                        <span className="text-[10px] text-gray-400 block">
                          {Math.round(
                            (checkOutDate.getTime() - checkInDate.getTime()) /
                              (1000 * 3600 * 24)
                          )}{" "}
                          malam
                        </span>
                      </td>

                      {/* Total */}
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-accent tabular-nums block">
                          {formatIDR(b.totalPrice)}
                        </span>
                        {b.status === "DP" || b.status === "DP_50" ? (
                          <div className="mt-0.5 space-y-0.5 text-[10px]">
                            <span className="text-emerald-700 font-semibold block">
                              DP: {formatIDR(b.dpAmount || Math.round(b.totalPrice * 0.5))}
                            </span>
                            <span className="text-sky-800 font-bold block">
                              Sisa: {formatIDR(b.totalPrice - (b.dpAmount || Math.round(b.totalPrice * 0.5)))}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-gray-500 block uppercase font-medium">
                            {b.paymentMethod}
                          </span>
                        )}
                      </td>

                      {/* Payment Proof with Preview & Direct Download */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1.5">
                          {b.paymentProofUrl ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedProofBooking(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold text-[11px] hover:bg-emerald-100 transition-colors cursor-pointer border border-emerald-200/50 shadow-2xs"
                                title="Lihat Bukti Transfer DP / Pembayaran"
                              >
                                <Eye className="w-3 h-3" />
                                <span>{b.status === "DP" || b.status === "DP_50" ? "Bukti DP" : "Lihat"}</span>
                              </button>

                              <button
                                type="button"
                                disabled={downloadingCode === b.code}
                                onClick={() =>
                                  handleDownloadProof(b.paymentProofUrl!, b.code)
                                }
                                className="p-1 rounded-lg bg-gray-100 text-gray-600 hover:text-primary hover:bg-gray-200 transition-colors cursor-pointer border border-gray-200/50 shadow-2xs disabled:opacity-50"
                                title="Unduh File Bukti Transfer"
                              >
                                {downloadingCode === b.code ? (
                                  <Loader2 className="w-3 h-3 animate-spin text-accent" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 italic">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{b.status === "DP" || b.status === "DP_50" ? "DP Terlampir" : "Belum Ada"}</span>
                            </span>
                          )}

                          {/* Settlement Proof indicator for DP */}
                          {(b.status === "DP" || b.status === "DP_50") && (
                            b.settlementProofUrl ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedProofBooking(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 font-semibold text-[11px] hover:bg-sky-100 transition-colors cursor-pointer border border-sky-200 shadow-2xs"
                                  title="Lihat Bukti Transfer Pelunasan"
                                >
                                  <FileCheck className="w-3 h-3 text-sky-600" />
                                  <span>Pelunasan</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={downloadingCode === `${b.code}-pelunasan`}
                                  onClick={() =>
                                    handleDownloadProof(
                                      b.settlementProofUrl!,
                                      `${b.code}-pelunasan`
                                    )
                                  }
                                  className="p-1 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 transition-colors cursor-pointer border border-sky-200 shadow-2xs"
                                  title="Unduh Bukti Pelunasan"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettlementModal({
                                    isOpen: true,
                                    booking: b,
                                    file: null,
                                    markConfirmed: true,
                                    uploading: false,
                                    error: "",
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-100/80 hover:bg-sky-200 text-sky-900 font-semibold text-[10px] transition-colors cursor-pointer border border-sky-300 w-fit"
                                title="Klik untuk mengunggah bukti pelunasan langsung"
                              >
                                <Plus className="w-2.5 h-2.5" />
                                <span>+ Bukti Pelunasan</span>
                              </button>
                            )
                          )}
                        </div>
                      </td>

                      {/* Status - Interactive Badge (Click to open Status Modal) */}
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => openStatusModal(b)}
                          className="group inline-flex items-center gap-1 cursor-pointer focus:outline-none"
                          title="Klik untuk mengubah status pesanan & catatan"
                        >
                          {getStatusBadge(b.status, true)}
                          <Edit3 className="w-3 h-3 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </button>
                      </td>

                      {/* Actions Column: Contextual Quick Button + 3-Dots Dropdown */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="relative inline-flex items-center justify-end gap-1.5">
                          {/* 1. Contextual Quick Action Button */}
                          {b.status === "PENDING" && (
                            <button
                              type="button"
                              disabled={updatingId === b.id}
                              onClick={() => openStatusModal(b, "CONFIRMED")}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-700 transition-all shadow-xs disabled:opacity-40 cursor-pointer"
                              title="Verifikasi & Konfirmasi Pembayaran"
                            >
                              {updatingId === b.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Verifikasi</span>
                                </>
                              )}
                            </button>
                          )}

                          {(b.status === "DP" || b.status === "DP_50") && (
                            <button
                              type="button"
                              disabled={updatingId === b.id}
                              onClick={() => {
                                if (b.settlementProofUrl) {
                                  handleUpdateStatus(
                                    b.id,
                                    "CONFIRMED",
                                    "Pelunasan telah diverifikasi oleh manajer"
                                  );
                                } else {
                                  setSettlementModal({
                                    isOpen: true,
                                    booking: b,
                                    file: null,
                                    markConfirmed: true,
                                    uploading: false,
                                    error: "",
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 text-white font-semibold text-xs hover:bg-sky-700 transition-all shadow-xs disabled:opacity-40 cursor-pointer"
                              title={
                                b.settlementProofUrl
                                  ? "Verifikasi Pelunasan & Jadikan Lunas"
                                  : "Unggah Bukti Pelunasan Langsung"
                              }
                            >
                              {updatingId === b.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>
                                    {b.settlementProofUrl
                                      ? "Verifikasi Lunas"
                                      : "Upload Pelunasan"}
                                  </span>
                                </>
                              )}
                            </button>
                          )}

                          {b.status === "CONFIRMED" && (
                            <button
                              type="button"
                              disabled={updatingId === b.id}
                              onClick={() =>
                                handleUpdateStatus(b.id, "CHECKED_IN")
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-all shadow-xs disabled:opacity-40 cursor-pointer"
                              title="Tamu Datang & Check-In di Villa"
                            >
                              {updatingId === b.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <>
                                  <Building className="w-3.5 h-3.5" />
                                  <span>Check-In</span>
                                </>
                              )}
                            </button>
                          )}

                          {b.status === "CHECKED_IN" && (
                            <button
                              type="button"
                              disabled={updatingId === b.id}
                              onClick={() =>
                                handleUpdateStatus(b.id, "COMPLETED")
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-600 text-white font-semibold text-xs hover:bg-purple-700 transition-all shadow-xs disabled:opacity-40 cursor-pointer"
                              title="Tamu Selesai Menginap (Check-Out)"
                            >
                              {updatingId === b.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <>
                                  <CheckCheck className="w-3.5 h-3.5" />
                                  <span>Selesai</span>
                                </>
                              )}
                            </button>
                          )}

                          {(b.status === "COMPLETED" || b.status === "CANCELLED") && (
                            <button
                              type="button"
                              onClick={() => openStatusModal(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gray-100 text-gray-600 font-semibold text-xs hover:bg-gray-200 transition-colors cursor-pointer"
                              title="Ubah Status / Catatan"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Ubah</span>
                            </button>
                          )}

                          {/* Quick Customize & Download PDF Button */}
                          <button
                            type="button"
                            onClick={() => openInvoiceModal(b)}
                            className="p-1.5 rounded-xl border border-gray-200 bg-white text-gray-500 hover:text-[#C8A44E] hover:border-[#C8A44E] hover:bg-amber-50/50 transition-colors cursor-pointer"
                            title="Kustomisasi & Unduh Invoice PDF"
                          >
                            <FileText className="w-4 h-4 text-[#C8A44E]" />
                          </button>

                          {/* 2. Three-Dots Menu Trigger */}
                          <button
                            type="button"
                            onClick={() =>
                              setOpenActionMenuId(isMenuOpen ? null : b.id)
                            }
                            className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                              isMenuOpen
                                ? "bg-primary text-white border-primary"
                                : "bg-white text-gray-500 border-gray-200 hover:text-gray-800 hover:bg-gray-100"
                            }`}
                            title="Menu Aksi Lainnya"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {/* 3. Dropdown Menu */}
                          {isMenuOpen && (
                            <>
                              {/* Click-outside backdrop */}
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setOpenActionMenuId(null)}
                              />

                              <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 z-30 py-1.5 text-left animate-fade-in divide-y divide-gray-100">
                                <div className="py-1">
                                  {/* Ubah Status */}
                                  <button
                                    type="button"
                                    onClick={() => openStatusModal(b)}
                                    className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5 text-accent" />
                                    <span>Ubah Status & Catatan</span>
                                  </button>

                                  {/* Lihat Bukti Transfer DP / Awal */}
                                  {b.paymentProofUrl && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          setSelectedProofBooking(b);
                                        }}
                                        className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                        <span>
                                          {b.status === "DP" || b.status === "DP_50"
                                            ? "Lihat Bukti Transfer DP"
                                            : "Lihat Bukti Transfer"}
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={downloadingCode === b.code}
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          handleDownloadProof(
                                            b.paymentProofUrl!,
                                            b.code
                                          );
                                        }}
                                        className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                      >
                                        <Download className="w-3.5 h-3.5 text-primary" />
                                        <span>Unduh Bukti Transfer</span>
                                      </button>
                                    </>
                                  )}

                                  {/* Settlement options for DP_50 */}
                                  {(b.status === "DP" || b.status === "DP_50") && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenActionMenuId(null);
                                          setSettlementModal({
                                            isOpen: true,
                                            booking: b,
                                            file: null,
                                            markConfirmed: true,
                                            uploading: false,
                                            error: "",
                                          });
                                        }}
                                        className="w-full px-3.5 py-2 text-xs text-sky-800 hover:bg-sky-50 flex items-center gap-2.5 transition-colors cursor-pointer font-medium"
                                      >
                                        <UploadCloud className="w-3.5 h-3.5 text-sky-600" />
                                        <span>Upload Bukti Pelunasan</span>
                                      </button>

                                      {b.settlementProofUrl && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenActionMenuId(null);
                                              setSelectedProofBooking(b);
                                            }}
                                            className="w-full px-3.5 py-2 text-xs text-sky-800 hover:bg-sky-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                          >
                                            <FileCheck className="w-3.5 h-3.5 text-sky-600" />
                                            <span>Lihat Bukti Pelunasan</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenActionMenuId(null);
                                              handleUpdateStatus(
                                                b.id,
                                                "CONFIRMED",
                                                "Pelunasan telah diverifikasi oleh manajer"
                                              );
                                            }}
                                            className="w-full px-3.5 py-2 text-xs text-emerald-800 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors cursor-pointer font-semibold"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>Jadikan LUNAS (Confirmed)</span>
                                          </button>
                                        </>
                                      )}
                                    </>
                                  )}
                                </div>

                                {/* Dokumen PDF & Email Section */}
                                <div className="py-1">
                                  {/* Unduh Voucher PDF */}
                                  <button
                                    type="button"
                                    onClick={() => openInvoiceModal(b)}
                                    className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-[#C8A44E]" />
                                    <span>Kustomisasi & Unduh Invoice (PDF)</span>
                                  </button>

                                  {/* Kirim Ulang Email ke Tamu via Resend */}
                                  <button
                                    type="button"
                                    disabled={sendingEmailCode === b.code}
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      handleSendEmail(b);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    {sendingEmailCode === b.code ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C8A44E]" />
                                    ) : (
                                      <Mail className="w-3.5 h-3.5 text-blue-600" />
                                    )}
                                    <span>Kirim Email Voucher ke Tamu</span>
                                  </button>
                                </div>

                                <div className="py-1">
                                  {/* Kirim WhatsApp */}
                                  <a
                                    href={`https://wa.me/${normalizeWhatsAppPhone(b.guestPhone)}?text=${encodeURIComponent(
                                      `Halo ${b.guestName}, kami dari manajemen ${siteName} mengonfirmasi reservasi ${b.code} di ${b.villa.name}.`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => setOpenActionMenuId(null)}
                                    className="w-full px-3.5 py-2 text-xs text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Chat WhatsApp Tamu</span>
                                  </a>

                                  {/* Salin Ringkasan */}
                                  <button
                                    type="button"
                                    onClick={() => copyBookingSummary(b)}
                                    className="w-full px-3.5 py-2 text-xs text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5 text-gray-500" />
                                    <span>Salin Rincian Pesanan</span>
                                  </button>
                                </div>

                                {b.status !== "CANCELLED" && (
                                  <div className="py-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        if (
                                          confirm(
                                            `Batalkan pesanan ${b.code} atas nama ${b.guestName}? Tanggal villa akan kembali dibuka untuk tamu lain.`
                                          )
                                        ) {
                                          handleUpdateStatus(
                                            b.id,
                                            "CANCELLED",
                                            "Dibatalkan oleh manajer via menu aksi",
                                            "Dibatalkan oleh pengelola."
                                          );
                                        }
                                      }}
                                      className="w-full px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Batalkan Pesanan</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    Tidak ada data reservasi yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Proof Preview Modal with Download & Actions */}
      {selectedProofBooking && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl animate-fade-in border border-gray-100 flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-cream/40 shrink-0">
              <div>
                <span className="text-[10px] font-bold text-accent uppercase tracking-wider block">
                  Bukti Transfer
                </span>
                <h3 className="font-bold text-base text-primary">
                  {selectedProofBooking.code} &bull; {selectedProofBooking.guestName}
                </h3>
                <p className="text-xs text-gray-500">
                  Total Bayar:{" "}
                  <span className="font-bold text-accent">
                    {formatIDR(selectedProofBooking.totalPrice)}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* Download PDF Voucher & Invoice */}
                <button
                  type="button"
                  onClick={() => openInvoiceModal(selectedProofBooking)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1a2e] text-white text-xs font-semibold hover:bg-[#252542] transition-all shadow-xs cursor-pointer"
                  title="Kustomisasi & Unduh Invoice PDF"
                >
                  <FileText className="w-3.5 h-3.5 text-[#C8A44E]" />
                  <span className="hidden sm:inline">Invoice PDF</span>
                </button>

                {/* Header Download Button */}
                {selectedProofBooking.paymentProofUrl && (
                  <button
                    type="button"
                    disabled={downloadingCode === selectedProofBooking.code}
                    onClick={() =>
                      handleDownloadProof(
                        selectedProofBooking.paymentProofUrl!,
                        selectedProofBooking.code
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-light transition-all shadow-xs cursor-pointer disabled:opacity-50"
                    title="Unduh File Bukti Transfer"
                  >
                    {downloadingCode === selectedProofBooking.code ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Unduh Bukti</span>
                  </button>
                )}

                {/* Open in new tab */}
                {selectedProofBooking.paymentProofUrl && (
                  <a
                    href={normalizeMediaUrl(selectedProofBooking.paymentProofUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl text-gray-500 hover:text-primary hover:bg-gray-100 transition-colors"
                    title="Buka gambar di tab baru"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedProofBooking(null)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 flex flex-col items-center w-full">
              {/* Proof image/pdf render */}
              <div className="w-full space-y-4">
                {/* 1. DP / Initial Proof */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      {selectedProofBooking.status === "DP" || selectedProofBooking.status === "DP_50"
                        ? "1. Bukti Transfer DP"
                        : "Bukti Transfer Pembayaran"}
                    </span>
                    {selectedProofBooking.paymentProofUrl && (
                      <a
                        href={normalizeMediaUrl(selectedProofBooking.paymentProofUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-accent hover:underline inline-flex items-center gap-1 font-medium"
                      >
                        <span>Buka Tab Baru</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {selectedProofBooking.paymentProofUrl?.endsWith(".pdf") ? (
                    <div className="p-6 text-center bg-gray-50 rounded-2xl w-full border border-gray-200">
                      <FileText className="w-10 h-10 text-primary mx-auto mb-2" />
                      <p className="text-xs text-gray-600 mb-3 font-medium">
                        Bukti DP berupa dokumen PDF.
                      </p>
                      <button
                        type="button"
                        disabled={downloadingCode === selectedProofBooking.code}
                        onClick={() =>
                          handleDownloadProof(
                            selectedProofBooking.paymentProofUrl!,
                            `${selectedProofBooking.code}-dp`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-accent text-white rounded-xl text-xs font-semibold hover:bg-accent-light transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh Dokumen PDF DP</span>
                      </button>
                    </div>
                  ) : selectedProofBooking.paymentProofUrl ? (
                    <div className="relative w-full h-72 rounded-2xl overflow-hidden bg-gray-50 border border-gray-200 flex items-center justify-center">
                      <Image
                        src={normalizeMediaUrl(selectedProofBooking.paymentProofUrl) || ""}
                        alt="Bukti Transfer DP"
                        fill
                        unoptimized
                        className="object-contain"
                      />
                    </div>
                  ) : (
                    <div className="p-6 text-center bg-gray-50 rounded-2xl border border-gray-200 text-xs text-gray-400">
                      Bukti transfer belum diunggah.
                    </div>
                  )}
                </div>

                {/* 2. Settlement Proof for DP */}
                {(selectedProofBooking.status === "DP" || selectedProofBooking.status === "DP_50") && (
                  <div className="pt-3 border-t border-gray-200">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-sky-900 uppercase tracking-wider flex items-center gap-1.5">
                        <FileCheck className="w-3.5 h-3.5 text-sky-600" />
                        <span>2. Bukti Transfer Pelunasan</span>
                      </span>
                      {selectedProofBooking.settlementProofUrl && (
                        <a
                          href={normalizeMediaUrl(selectedProofBooking.settlementProofUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-accent hover:underline inline-flex items-center gap-1 font-medium"
                        >
                          <span>Buka Tab Baru</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {selectedProofBooking.settlementProofUrl ? (
                      selectedProofBooking.settlementProofUrl.endsWith(".pdf") ? (
                        <div className="p-6 text-center bg-sky-50/60 rounded-2xl w-full border border-sky-200">
                          <FileText className="w-10 h-10 text-sky-700 mx-auto mb-2" />
                          <p className="text-xs text-sky-900 mb-3 font-medium">
                            Bukti pelunasan berupa dokumen PDF.
                          </p>
                          <button
                            type="button"
                            disabled={downloadingCode === `${selectedProofBooking.code}-pelunasan`}
                            onClick={() =>
                              handleDownloadProof(
                                selectedProofBooking.settlementProofUrl!,
                                `${selectedProofBooking.code}-pelunasan`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-xl text-xs font-semibold hover:bg-sky-700 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh Dokumen PDF Pelunasan</span>
                          </button>
                        </div>
                      ) : (
                        <div className="relative w-full h-72 rounded-2xl overflow-hidden bg-sky-50/40 border border-sky-200 flex items-center justify-center">
                          <Image
                            src={normalizeMediaUrl(selectedProofBooking.settlementProofUrl) || ""}
                            alt="Bukti Transfer Pelunasan"
                            fill
                            unoptimized
                            className="object-contain"
                          />
                        </div>
                      )
                    ) : (
                      <div className="p-6 text-center bg-sky-50/40 rounded-2xl border border-sky-200 text-xs space-y-2">
                        <p className="text-sky-900 font-semibold">
                          Tamu belum mengunggah bukti transfer pelunasan.
                        </p>
                        <p className="text-[11px] text-gray-500">
                          Pelunasan wajib diselesaikan paling lambat H-1 sebelum jadwal check-in.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSettlementModal({
                              isOpen: true,
                              booking: selectedProofBooking,
                              file: null,
                              markConfirmed: true,
                              uploading: false,
                              error: "",
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white font-semibold text-xs hover:bg-sky-700 transition-colors shadow-xs cursor-pointer mt-1"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          <span>Upload Bukti Pelunasan Sekarang (Manajer)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Summary Card */}
              <div className="mt-4 w-full bg-cream/70 rounded-2xl p-4 border border-gray-100 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-gray-400 font-medium block">
                    Metode Pembayaran
                  </span>
                  <span className="font-bold text-gray-800 uppercase">
                    {selectedProofBooking.paymentMethod}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-medium block">
                    {selectedProofBooking.status === "DP" || selectedProofBooking.status === "DP_50"
                      ? "Rincian Tagihan"
                      : "Total Tagihan"}
                  </span>
                  <span className="font-bold text-accent block">
                    {formatIDR(selectedProofBooking.totalPrice)}
                  </span>
                  {(selectedProofBooking.status === "DP" || selectedProofBooking.status === "DP_50") && (
                    <span className="text-[10px] text-emerald-700 font-semibold block">
                      DP: {formatIDR(selectedProofBooking.dpAmount || Math.round(selectedProofBooking.totalPrice * 0.5))} &bull; Sisa: {formatIDR(selectedProofBooking.totalPrice - (selectedProofBooking.dpAmount || Math.round(selectedProofBooking.totalPrice * 0.5)))}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-medium block">
                    Waktu Upload DP
                  </span>
                  <span className="text-gray-700 font-medium">
                    {selectedProofBooking.paymentProofUploadedAt
                      ? format(
                          parseISO(selectedProofBooking.paymentProofUploadedAt),
                          "d MMM yyyy, HH:mm",
                          { locale: localeId }
                        )
                      : "Terlampir"}
                  </span>
                </div>
              </div>

              {/* Add-ons Ordered if any */}
              {selectedProofBooking.addons && selectedProofBooking.addons.length > 0 && (
                <div className="mt-3.5 w-full p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-800">
                    <span className="flex items-center gap-1.5 text-accent">
                      <Package className="w-4 h-4" />
                      Add-on / Fasilitas Ekstra Dipesan ({selectedProofBooking.addons.length}):
                    </span>
                    <span className="text-gray-500 font-semibold">
                      Total {formatIDR(selectedProofBooking.addons.reduce((sum, a) => sum + a.subtotal, 0))}
                    </span>
                  </div>
                  <div className="divide-y divide-gray-200/60 text-xs">
                    {selectedProofBooking.addons.map((a) => (
                      <div key={a.id} className="py-1.5 flex justify-between items-center text-gray-700">
                        <span>
                          <strong className="text-primary">{a.name}</strong> × {a.qty} {a.unit}
                        </span>
                        <span className="font-semibold text-accent tabular-nums">
                          {formatIDR(a.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Catatan Pembeli / Tamu */}
              {selectedProofBooking.notes && (
                <div className="mt-3 w-full p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-xs">
                  <span className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                    Catatan dari Pembeli / Tamu:
                  </span>
                  <p className="text-amber-800 italic leading-relaxed">
                    &ldquo;{selectedProofBooking.notes}&rdquo;
                  </p>
                </div>
              )}

              {/* Catatan Internal Admin / Manajer */}
              {selectedProofBooking.adminNotes && (
                <div className="mt-3 w-full p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200/70 text-xs">
                  <span className="font-bold text-indigo-900 flex items-center gap-1.5 mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                    Catatan Internal Admin / Manajer:
                  </span>
                  <p className="text-indigo-800 leading-relaxed">
                    {selectedProofBooking.adminNotes}
                  </p>
                </div>
              )}

              {/* Catatan Kustom Invoice PDF */}
              {selectedProofBooking.invoiceNotes && (
                <div className="mt-3 w-full p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/70 text-xs">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5 mb-1">
                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                    Catatan Kustom Invoice PDF:
                  </span>
                  <p className="text-emerald-800 leading-relaxed whitespace-pre-line">
                    {selectedProofBooking.invoiceNotes}
                  </p>
                </div>
              )}

              {/* Rejection Reason if Cancelled */}
              {selectedProofBooking.status === "CANCELLED" && selectedProofBooking.rejectionReason && (
                <div className="mt-3 w-full p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs">
                  <span className="font-bold text-rose-900 flex items-center gap-1.5 mb-1">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    Alasan Pembatalan / Penolakan Bukti:
                  </span>
                  <p className="text-rose-700 font-medium">
                    {selectedProofBooking.rejectionReason}
                  </p>
                </div>
              )}

              {/* Action Buttons Footer */}
              <div className="mt-5 w-full flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100">
                {/* Secondary Download Button */}
                <button
                  type="button"
                  disabled={downloadingCode === selectedProofBooking.code}
                  onClick={() =>
                    handleDownloadProof(
                      selectedProofBooking.paymentProofUrl!,
                      selectedProofBooking.code
                    )
                  }
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {downloadingCode === selectedProofBooking.code ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Unduh Bukti Transfer</span>
                </button>

                <div className="w-full sm:w-auto flex items-center justify-end gap-2">
                  {selectedProofBooking.status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        disabled={updatingId === selectedProofBooking.id}
                        onClick={() => {
                          setRejectModal({
                            isOpen: true,
                            booking: selectedProofBooking,
                            reason: "",
                          });
                        }}
                        className="px-3.5 py-2.5 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        Tolak Bukti
                      </button>

                      <button
                        type="button"
                        disabled={updatingId === selectedProofBooking.id}
                        onClick={() =>
                          handleUpdateStatus(
                            selectedProofBooking.id,
                            "CONFIRMED",
                            "Bukti transfer disetujui via modal preview"
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Setujui & Konfirmasi</span>
                      </button>
                    </>
                  )}

                  {(selectedProofBooking.status === "DP" || selectedProofBooking.status === "DP_50") && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSettlementModal({
                            isOpen: true,
                            booking: selectedProofBooking,
                            file: null,
                            markConfirmed: true,
                            uploading: false,
                            error: "",
                          });
                        }}
                        className="px-3.5 py-2.5 rounded-xl border border-sky-300 text-sky-700 text-xs font-semibold hover:bg-sky-50 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>Upload Pelunasan</span>
                      </button>

                      <button
                        type="button"
                        disabled={updatingId === selectedProofBooking.id}
                        onClick={() =>
                          handleUpdateStatus(
                            selectedProofBooking.id,
                            "CONFIRMED",
                            "Pelunasan disetujui via modal preview bukti"
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Verifikasi & Jadikan LUNAS</span>
                      </button>
                    </>
                  )}

                  <a
                    href={`https://wa.me/${normalizeWhatsAppPhone(selectedProofBooking.guestPhone)}?text=${encodeURIComponent(
                      `Halo ${selectedProofBooking.guestName}, terkait bukti transfer reservasi ${selectedProofBooking.code} untuk ${selectedProofBooking.villa.name} di ${siteName}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2.5 rounded-xl bg-green-500 text-white text-xs font-semibold hover:bg-green-600 flex items-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Status Change Modal */}
      {statusModal.isOpen && statusModal.booking && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in border border-gray-100 flex flex-col max-h-[92vh]">
            {/* Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-cream/40 shrink-0">
              <div>
                <span className="text-[10px] font-bold text-accent uppercase tracking-wider block">
                  Kelola Operasional
                </span>
                <h3 className="font-bold text-lg font-display text-primary">
                  Ubah Status Reservasi
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Kode:{" "}
                  <span className="font-mono font-bold text-primary">
                    {statusModal.booking.code}
                  </span>{" "}
                  &bull; {statusModal.booking.guestName}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setStatusModal((prev) => ({ ...prev, isOpen: false }))
                }
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Add-ons Ordered if any */}
              {statusModal.booking.addons && statusModal.booking.addons.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                    <span className="flex items-center gap-1.5 text-accent">
                      <Package className="w-4 h-4" />
                      Add-on / Fasilitas Ekstra Dipesan:
                    </span>
                    <span className="text-gray-500 font-semibold">
                      Total {statusModal.booking.addons.length} item
                    </span>
                  </div>
                  <div className="divide-y divide-gray-200/60 text-xs">
                    {statusModal.booking.addons.map((a) => (
                      <div key={a.id} className="py-1.5 flex justify-between items-center text-gray-700">
                        <span>
                          <strong className="text-primary">{a.name}</strong> × {a.qty} {a.unit}
                        </span>
                        <span className="font-semibold text-accent tabular-nums">
                          {formatIDR(a.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Pilih Status Baru
                </label>
                <div className="space-y-2">
                  {[
                    {
                      id: "PENDING",
                      label: "Menunggu Verifikasi",
                      desc: "Tamu belum bayar atau bukti transfer belum diverifikasi",
                      badgeColor: "bg-amber-100 text-amber-800 border-amber-300",
                      activeBorder: "border-amber-500 bg-amber-50/40",
                      icon: Clock,
                    },
                    {
                      id: "DP",
                      label: "DP (Uang Muka Disesuaikan)",
                      desc: "Uang muka awal telah diterima, sisa tagihan wajib dilunasi paling lambat H-1 check-in",
                      badgeColor: "bg-sky-100 text-sky-800 border-sky-300",
                      activeBorder: "border-sky-500 bg-sky-50/40",
                      icon: ShieldCheck,
                    },
                    {
                      id: "CONFIRMED",
                      label: "Terkonfirmasi (Lunas / Valid)",
                      desc: "Pembayaran telah diverifikasi, reservasi sah & tanggal villa dikunci",
                      badgeColor: "bg-emerald-100 text-emerald-800 border-emerald-300",
                      activeBorder: "border-emerald-500 bg-emerald-50/40",
                      icon: CheckCircle2,
                    },
                    {
                      id: "CHECKED_IN",
                      label: "Check-In (Sedang Menginap)",
                      desc: "Tamu sudah tiba di villa dan sedang menjalani masa tinggal",
                      badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
                      activeBorder: "border-blue-500 bg-blue-50/40",
                      icon: Building,
                    },
                    {
                      id: "COMPLETED",
                      label: "Selesai (Check-Out)",
                      desc: "Tamu telah selesai menginap dan check-out dari villa",
                      badgeColor: "bg-purple-100 text-purple-800 border-purple-300",
                      activeBorder: "border-purple-500 bg-purple-50/40",
                      icon: CheckCheck,
                    },
                    {
                      id: "CANCELLED",
                      label: "Dibatalkan",
                      desc: "Pesanan dibatalkan / tidak hadir (no-show)",
                      badgeColor: "bg-rose-100 text-rose-800 border-rose-300",
                      activeBorder: "border-rose-500 bg-rose-50/40",
                      icon: X,
                    },
                  ].map((option) => {
                    const isSelected =
                      statusModal.targetStatus === option.id ||
                      (option.id === "DP" && statusModal.targetStatus === "DP_50");
                    const IconComp = option.icon;
                    return (
                      <div
                        key={option.id}
                        onClick={() =>
                          setStatusModal((prev) => ({
                            ...prev,
                            targetStatus: option.id as any,
                          }))
                        }
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? `${option.activeBorder} shadow-xs ring-1 ring-accent/30`
                            : "border-gray-200 hover:border-gray-300 hover:bg-gray-50/50"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected
                                ? "border-accent bg-accent text-white"
                                : "border-gray-300 bg-white"
                            }`}
                          >
                            {isSelected && (
                              <div className="w-1.5 h-1.5 rounded-full bg-white" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-gray-800">
                                {option.label}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${option.badgeColor}`}
                              >
                                <IconComp className="w-2.5 h-2.5 inline mr-1" />
                                {option.id}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {option.desc}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* DP Amount Input when DP is selected */}
              {(statusModal.targetStatus === "DP" || statusModal.targetStatus === "DP_50") && (
                <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-sky-950">
                      Nominal DP yang Diterima (Rp) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setStatusModal((prev) => ({
                            ...prev,
                            dpAmount: String(
                              Math.round((statusModal.booking?.totalPrice || 0) * 0.3)
                            ),
                          }))
                        }
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                      >
                        30%
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStatusModal((prev) => ({
                            ...prev,
                            dpAmount: String(
                              Math.round((statusModal.booking?.totalPrice || 0) * 0.5)
                            ),
                          }))
                        }
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                      >
                        50%
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={statusModal.booking?.totalPrice}
                      value={statusModal.dpAmount}
                      onChange={(e) =>
                        setStatusModal((prev) => ({
                          ...prev,
                          dpAmount: e.target.value,
                        }))
                      }
                      placeholder={String(
                        Math.round((statusModal.booking?.totalPrice || 0) * 0.5)
                      )}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-sky-300 text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>
                  {statusModal.booking && (
                    <div className="pt-1.5 border-t border-dashed border-sky-200/80 flex items-center justify-between text-[11px]">
                      <span className="text-gray-600">
                        Total Biaya: <strong className="text-gray-900">{formatIDR(statusModal.booking.totalPrice)}</strong>
                      </span>
                      <span className="font-bold text-sky-900">
                        Sisa Pelunasan:{" "}
                        <span className="text-accent tabular-nums">
                          {formatIDR(
                            Math.max(
                              0,
                              statusModal.booking.totalPrice -
                                (parseInt(statusModal.dpAmount) || 0)
                            )
                          )}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Catatan Pembeli / Tamu (Read-only reference) */}
              {statusModal.booking.notes && (
                <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-xs">
                  <span className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                    Catatan dari Pembeli / Tamu:
                  </span>
                  <p className="text-amber-800 italic leading-relaxed">
                    &ldquo;{statusModal.booking.notes}&rdquo;
                  </p>
                </div>
              )}

              {/* Rejection Reason input when CANCELLED */}
              {statusModal.targetStatus === "CANCELLED" && (
                <div>
                  <label className="block text-xs font-bold text-rose-700 mb-1">
                    Alasan Pembatalan / Penolakan * (Akan ditampilkan ke Tamu)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Contoh: Bukti transfer buram / nominal tidak sesuai / salah rekening tujuan..."
                    value={statusModal.rejectionReason}
                    onChange={(e) =>
                      setStatusModal((prev) => ({ ...prev, rejectionReason: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rose-300 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 bg-rose-50/20 text-xs"
                  />
                </div>
              )}

              {/* Catatan Internal Admin / Manajer */}
              <div>
                <label className="block text-xs font-semibold text-indigo-900 mb-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Catatan Internal Admin / Manajer (opsional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Bukti transfer BCA telah dicek mutasi rekening, sudah valid. (Hanya tampil di dashboard)"
                  value={statusModal.adminNotes}
                  onChange={(e) =>
                    setStatusModal((prev) => ({ ...prev, adminNotes: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-indigo-50/15"
                />
              </div>

              {/* Catatan Kustom Invoice PDF */}
              <div>
                <label className="block text-xs font-semibold text-emerald-900 mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Catatan Kustom Invoice PDF (opsional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Kosongkan untuk memakai catatan default (Catatan Pembeli). Jika diisi, teks ini akan tercetak pada bagian Catatan & Keterangan di Invoice PDF."
                  value={statusModal.invoiceNotes}
                  onChange={(e) =>
                    setStatusModal((prev) => ({ ...prev, invoiceNotes: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-emerald-50/15"
                />
              </div>

              {/* Action buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setStatusModal((prev) => ({ ...prev, isOpen: false }))
                  }
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-xs font-semibold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={
                    updatingId === statusModal.booking.id ||
                    (statusModal.targetStatus === "CANCELLED" && !statusModal.rejectionReason.trim())
                  }
                  onClick={async () => {
                    const numDp =
                      statusModal.targetStatus === "DP" ||
                      (statusModal.targetStatus as string) === "DP_50"
                        ? parseInt(statusModal.dpAmount) || undefined
                        : undefined;
                    await handleUpdateStatus(
                      statusModal.booking!.id,
                      statusModal.targetStatus,
                      statusModal.adminNotes.trim() || null,
                      statusModal.targetStatus === "CANCELLED"
                        ? statusModal.rejectionReason.trim()
                        : undefined,
                      numDp,
                      statusModal.invoiceNotes.trim() || null
                    );
                  }}
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-semibold transition-colors flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50 ${
                    statusModal.targetStatus === "CANCELLED"
                      ? "bg-rose-600 hover:bg-rose-700 shadow-rose-200"
                      : "bg-accent hover:bg-accent-light shadow-accent/20"
                  }`}
                >
                  {updatingId === statusModal.booking.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>{statusModal.targetStatus === "CANCELLED" ? "Batalkan Pesanan" : "Simpan Status"}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Direct Booking Modal ("+ Buat Booking Langsung") */}
      {directBookingOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-fade-in">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-cream/40">
              <div>
                <span className="text-[10px] font-bold text-accent uppercase tracking-wider">
                  Operasional Manajer
                </span>
                <h3 className="font-bold text-lg font-display text-primary">
                  Buat Booking Langsung (Direct Order)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Input pesanan walk-in, WhatsApp, atau telepon langsung tanpa harus lewat checkout publik.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDirectBookingModal}
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdDirectCode ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-lg text-primary">
                  Booking Berhasil Dibuat!
                </h4>
                <div className="bg-cream px-4 py-3 rounded-2xl border border-gray-200 inline-block">
                  <span className="text-xs text-gray-500 block">Kode Booking</span>
                  <span className="font-mono text-xl font-bold text-primary">
                    {createdDirectCode}
                  </span>
                </div>
                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                  Pesanan telah tersimpan di sistem {siteName} dan tanggal villa telah otomatis diblokir.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => copyCode(createdDirectCode)}
                    className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-semibold text-gray-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Kode</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeDirectBookingModal}
                    className="px-5 py-2 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-light cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateDirectBooking} className="p-6 space-y-4">
                {directError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{directError}</span>
                  </div>
                )}

                {/* Villa Picker */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Pilih Villa <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={directVillaId}
                    onChange={(e) => setDirectVillaId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                  >
                    {villas.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} (Kapasitas: {v.capacity} orang)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Tanggal Check-In <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={directCheckIn}
                      onChange={(e) => setDirectCheckIn(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Tanggal Check-Out <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={directCheckOut}
                      onChange={(e) => setDirectCheckOut(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>
                </div>

                {/* Guest Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Nama Tamu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Pak Herman"
                      value={directGuestName}
                      onChange={(e) => setDirectGuestName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      WhatsApp / HP <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="628123456789"
                      value={directGuestPhone}
                      onChange={(e) => setDirectGuestPhone(formatWhatsAppInput(e.target.value))}
                      onBlur={() => setDirectGuestPhone((prev) => normalizeWhatsAppPhone(prev))}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Email Tamu <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="tamu@mail.com"
                      value={directGuestEmail}
                      onChange={(e) => setDirectGuestEmail(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Kota Asal
                    </label>
                    <input
                      type="text"
                      placeholder="Bandung"
                      value={directGuestCity}
                      onChange={(e) => setDirectGuestCity(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Jumlah Tamu
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={directGuestsCount}
                      onChange={(e) =>
                        setDirectGuestsCount(parseInt(e.target.value, 10) || 1)
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>
                </div>

                {/* Promo Code Picker */}
                <div className="p-3.5 rounded-2xl bg-cream/70 border border-gray-200 space-y-1.5">
                  <label
                    htmlFor="direct-promo-code"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Kode Promo (Opsional)
                  </label>
                  <select
                    id="direct-promo-code"
                    value={directPromoCode}
                    onChange={(e) => setDirectPromoCode(e.target.value)}
                    disabled={directPromosLoading || directPromos.length === 0}
                    aria-describedby="direct-promo-help"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-accent disabled:bg-gray-50 disabled:text-gray-400"
                  >
                    {directPromosLoading ? (
                      <option value="">Memuat daftar promo...</option>
                    ) : directPromos.length === 0 ? (
                      <option value="">Tidak ada promo aktif saat ini</option>
                    ) : (
                      <>
                        <option value="">Tanpa promo (harga normal)</option>
                        {directPromos.map((p) => (
                          <option key={p.id} value={p.code}>
                            {p.code}, diskon {p.discountPercent}%, sampai{" "}
                            {new Date(p.validUntil).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                  {directPromosError ? (
                    <div className="flex items-center justify-between gap-2">
                      <p
                        id="direct-promo-help"
                        className="text-[11px] text-rose-600"
                      >
                        Gagal memuat daftar promo.
                      </p>
                      <button
                        type="button"
                        onClick={loadDirectPromos}
                        className="text-[11px] font-semibold text-accent hover:text-accent-light cursor-pointer shrink-0"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : (
                    <p id="direct-promo-help" className="text-[11px] text-gray-500">
                      {directPromosLoading
                        ? "Sedang mengambil daftar promo aktif."
                        : directPromos.length === 0
                          ? "Belum ada promo aktif. Booking tetap bisa disimpan dengan harga normal."
                          : "Pilih promo untuk memakai diskon. Diskon dihitung dari sewa villa, tanpa add-on."}
                    </p>
                  )}
                </div>

                {/* Status Selector */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Status Awal Booking
                  </label>
                  <select
                    value={directStatus}
                    onChange={(e) =>
                      setDirectStatus(
                        e.target.value as "CONFIRMED" | "DP" | "PENDING"
                      )
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                  >
                    <option value="CONFIRMED">
                      Langsung Terkonfirmasi (Lunas / Transfer Diterima)
                    </option>
                    <option value="DP">
                      DP / Uang Muka (Nominal DP Disesuaikan)
                    </option>
                    <option value="PENDING">
                      Menunggu Pembayaran (Tagihan Dikirim ke Tamu)
                    </option>
                  </select>
                </div>

                {/* DP Amount Input when directStatus === DP */}
                {(directStatus === "DP" || (directStatus as string) === "DP_50") && (
                  <div className="p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200 space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-sky-950">
                        Nominal DP yang Sudah Dibayar (Rp) *
                      </label>
                      {directPricingBreakdown && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDirectDpAmount(
                                String(Math.round(directTotal * 0.3))
                              )
                            }
                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                          >
                            30%
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDirectDpAmount(
                                String(Math.round(directTotal * 0.5))
                              )
                            }
                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-sky-200 text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                          >
                            50%
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={directTotal}
                        value={directDpAmount}
                        onChange={(e) => setDirectDpAmount(e.target.value)}
                        placeholder={
                          directPricingBreakdown
                            ? String(Math.round(directTotal * 0.5))
                            : "Masukkan nominal DP"
                        }
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-sky-300 text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-accent"
                      />
                    </div>
                  </div>
                )}

                {/* Live Villa Pricing Breakdown */}
                {directPricingBreakdown && (
                  <div className="p-3.5 rounded-2xl bg-cream/70 border border-gray-200 text-xs space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                      <span className="font-bold text-gray-700">
                        Kalkulasi Tarif Villa ({directPricingBreakdown.nights} malam):
                      </span>
                      <span className="font-bold text-accent text-sm tabular-nums">
                        {formatIDR(directPricingBreakdown.subtotal)}
                      </span>
                    </div>

                    {/* Breakdown per night */}
                    <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                      {directPricingBreakdown.breakdown.map((d) => (
                        <div key={d.date} className="flex justify-between text-[11px] text-gray-600">
                          <span>
                            {d.dayName} <span className="text-[10px] text-gray-400">({d.label})</span>
                          </span>
                          <span className="font-semibold text-gray-800 tabular-nums">
                            {formatIDR(d.price)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Status specific financial summary */}
                    {directStatus === "DP" || (directStatus as string) === "DP_50" ? (() => {
                      const numDp = directDpAmount
                        ? parseInt(directDpAmount) || 0
                        : Math.round(directTotal * 0.5);
                      const sisa = Math.max(0, directTotal - numDp);

                      return (
                        <div className="pt-2 border-t border-dashed border-gray-300 space-y-1">
                          <div className="flex justify-between font-semibold text-gray-700">
                            <span>
                              Subtotal Sewa ({directPricingBreakdown.nights} malam):
                            </span>
                            <span className="tabular-nums">
                              {formatIDR(directPricingBreakdown.subtotal)}
                            </span>
                          </div>
                          {directDiscount > 0 && directPromo && (
                            <div className="flex justify-between font-semibold text-emerald-700">
                              <span>
                                Diskon Promo [{directPromo.code}] ({directPromo.discountPercent}%):
                              </span>
                              <span className="tabular-nums">
                                -{formatIDR(directDiscount)}
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between font-bold text-primary">
                            <span>Total Tagihan Tamu:</span>
                            <span className="tabular-nums">
                              {formatIDR(directTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between font-semibold text-emerald-700">
                            <span>Tagihan DP Diterima:</span>
                            <span className="tabular-nums">
                              {formatIDR(numDp)}
                            </span>
                          </div>
                          <div className="flex justify-between font-semibold text-sky-800">
                            <span>Sisa Pelunasan:</span>
                            <span className="tabular-nums">
                              {formatIDR(sisa)}
                            </span>
                          </div>
                          {directCheckIn && (
                            <p className="text-[10px] text-sky-900 bg-sky-50 p-1.5 rounded-lg border border-sky-200 mt-1">
                              Batas waktu pelunasan: H-1 check-in (
                              {format(
                                subDays(parseISO(directCheckIn), 1),
                                "EEEE, d MMMM yyyy",
                                { locale: localeId }
                              )}
                              ).
                            </p>
                          )}
                        </div>
                      );
                    })() : (
                      <div className="pt-2 border-t border-dashed border-gray-300 space-y-1">
                        <div className="flex justify-between font-semibold text-gray-700">
                          <span>
                            Subtotal Sewa ({directPricingBreakdown.nights} malam):
                          </span>
                          <span className="tabular-nums">
                            {formatIDR(directPricingBreakdown.subtotal)}
                          </span>
                        </div>
                        {directDiscount > 0 && directPromo && (
                          <div className="flex justify-between font-semibold text-emerald-700">
                            <span>
                              Diskon Promo [{directPromo.code}] ({directPromo.discountPercent}%):
                            </span>
                            <span className="tabular-nums">
                              -{formatIDR(directDiscount)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-primary">
                          <span>
                            {directStatus === "CONFIRMED"
                              ? "Total Lunas:"
                              : "Total Tagihan Tamu:"}
                          </span>
                          <span className="text-accent text-sm tabular-nums">
                            {formatIDR(directTotal)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Upload Bukti Transfer Awal */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Upload Bukti Transfer{" "}
                    {directStatus === "DP" || (directStatus as string) === "DP_50" ? "DP" : "Pembayaran"} (Opsional)
                  </label>
                  <label className="border-2 border-dashed border-gray-200 hover:border-accent rounded-xl p-3 flex items-center justify-between cursor-pointer transition-colors bg-[#fafafa]">
                    <div className="flex items-center gap-2 text-xs text-gray-600 truncate mr-2">
                      <UploadCloud className="w-4 h-4 text-accent shrink-0" />
                      <span className="truncate">
                        {directProofFile
                          ? directProofFile.name
                          : "Pilih file bukti transfer (JPG, PNG, PDF)"}
                      </span>
                    </div>
                    {directProofFile ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setDirectProofFile(null);
                        }}
                        className="text-rose-600 hover:text-rose-800 text-[11px] font-semibold shrink-0"
                      >
                        Hapus
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-accent shrink-0">
                        Pilih File
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setDirectProofFile(f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Notes (Separated Buyer vs Admin) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 mb-1 flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                      <span>Catatan Pembeli / Tamu (Opsional)</span>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Contoh: Request extra bed / datang sore jam 16.00."
                      value={directGuestNotes}
                      onChange={(e) => setDirectGuestNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50/20 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
                    ></textarea>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-indigo-900 mb-1 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Catatan Internal Admin (Opsional)</span>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Contoh: Pesanan via WA Ibu Santi, pembayaran cash on check-in."
                      value={directAdminNotes}
                      onChange={(e) => setDirectAdminNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50/20 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    ></textarea>
                  </div>
                </div>

                {/* Submit */}
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={creatingDirect}
                    className="w-full py-3 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-light transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {creatingDirect ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span>Simpan & Terbitkan Kode Booking</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Tolak Bukti Transfer */}
      {rejectModal.isOpen && rejectModal.booking && (
        <div className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-fade-in space-y-4 border border-rose-100">
            <div className="flex items-start justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5 text-rose-600">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5 text-rose-600" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-primary">
                    Tolak Bukti Pembayaran
                  </h3>
                  <p className="text-xs text-gray-400">
                    Kode Booking: <strong className="text-primary font-mono">{rejectModal.booking.code}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectModal({ isOpen: false, booking: null, reason: "" })}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-gray-600">
              Pilih atau tuliskan alasan penolakan. Alasan ini akan <strong>langsung ditampilkan kepada tamu</strong> di halaman status reservasi mereka agar mereka dapat memperbaiki atau mengunggah ulang bukti transfer yang benar.
            </p>

            {/* Quick Chips */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                Pilihan Alasan Cepat:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Nominal transfer tidak sesuai / kurang",
                  "Foto bukti transfer buram atau tidak terbaca",
                  "Rekening tujuan salah (bukan rekening resmi)",
                  "Nama pengirim tidak cocok dengan mutasi bank",
                  "Batas waktu pembayaran (expired) telah habis",
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRejectModal((prev) => ({ ...prev, reason: chip }))}
                    className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      rejectModal.reason === chip
                        ? "bg-rose-100 text-rose-800 border-rose-300 font-semibold"
                        : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea */}
            <div>
              <label className="block text-xs font-semibold text-primary mb-1">
                Keterangan / Alasan Lengkap *
              </label>
              <textarea
                rows={3}
                required
                value={rejectModal.reason}
                onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder="Tuliskan instruksi atau alasan kenapa bukti transfer ditolak..."
                className="w-full text-xs p-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setRejectModal({ isOpen: false, booking: null, reason: "" })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectModal.reason.trim() || updatingId === rejectModal.booking.id}
                onClick={async () => {
                  await handleUpdateStatus(
                    rejectModal.booking!.id,
                    "CANCELLED",
                    undefined,
                    rejectModal.reason.trim()
                  );
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {updatingId === rejectModal.booking.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>Kirim Penolakan Bukti</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Upload Pelunasan (Manajer) */}
      {settlementModal.isOpen && settlementModal.booking && (
        <div className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-fade-in space-y-4 border border-sky-100">
            <div className="flex items-start justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5 text-sky-700">
                <div className="w-10 h-10 rounded-2xl bg-sky-100 flex items-center justify-center shrink-0">
                  <UploadCloud className="w-5 h-5 text-sky-700" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-primary">
                    Upload Bukti Pelunasan
                  </h3>
                  <p className="text-xs text-gray-500">
                    Kode:{" "}
                    <strong className="font-mono text-primary">
                      {settlementModal.booking.code}
                    </strong>{" "}
                    &bull; {settlementModal.booking.guestName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSettlementModal({
                    isOpen: false,
                    booking: null,
                    file: null,
                    markConfirmed: true,
                    uploading: false,
                    error: "",
                  })
                }
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Financial breakdown */}
            {(() => {
              const b = settlementModal.booking;
              const dp = b.dpAmount || Math.round(b.totalPrice * 0.5);
              const remaining = b.totalPrice - dp;

              return (
                <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/80 text-xs space-y-1.5">
                  <div className="flex justify-between text-gray-600">
                    <span>Total Tagihan:</span>
                    <span className="font-semibold text-gray-900">
                      {formatIDR(b.totalPrice)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>DP Diterima:</span>
                    <span className="font-semibold">- {formatIDR(dp)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-sky-200 font-bold text-sky-950">
                    <span>Sisa Pelunasan:</span>
                    <span className="text-accent text-sm tabular-nums">
                      {formatIDR(remaining)}
                    </span>
                  </div>
                </div>
              );
            })()}

            {settlementModal.error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{settlementModal.error}</span>
              </div>
            )}

            <form onSubmit={handleUploadSettlement} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Pilih File Bukti Transfer Pelunasan{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <label className="border-2 border-dashed border-sky-300 hover:border-accent rounded-2xl p-5 flex flex-col items-center justify-center cursor-pointer transition-colors bg-sky-50/20 text-center">
                  <UploadCloud className="w-7 h-7 text-sky-600 mb-1.5" />
                  <span className="text-xs font-semibold text-sky-950">
                    {settlementModal.file
                      ? settlementModal.file.name
                      : "Pilih foto bukti transfer atau resi"}
                  </span>
                  <span className="text-[10px] text-sky-700 mt-0.5">
                    JPG, PNG, WebP atau PDF (Maks. 10MB)
                  </span>
                  <span className="text-[10px] text-gray-500 mt-1">
                    Staf dapat mengunggah bukti kapan saja, termasuk setelah jadwal check-in.
                  </span>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        setSettlementModal((prev) => ({
                          ...prev,
                          file: f,
                          error: "",
                        }));
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2 p-3 rounded-xl bg-gray-50 border border-gray-200">
                <input
                  type="checkbox"
                  id="markConfirmedCheckbox"
                  checked={settlementModal.markConfirmed}
                  onChange={(e) =>
                    setSettlementModal((prev) => ({
                      ...prev,
                      markConfirmed: e.target.checked,
                    }))
                  }
                  className="rounded text-accent focus:ring-accent w-4 h-4 cursor-pointer"
                />
                <label
                  htmlFor="markConfirmedCheckbox"
                  className="text-xs font-medium text-gray-700 cursor-pointer select-none"
                >
                  Otomatis verifikasi status menjadi{" "}
                  <strong>Terkonfirmasi (LUNAS)</strong>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setSettlementModal({
                      isOpen: false,
                      booking: null,
                      file: null,
                      markConfirmed: true,
                      uploading: false,
                      error: "",
                    })
                  }
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    settlementModal.uploading || !settlementModal.file
                  }
                  className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {settlementModal.uploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Simpan Bukti Pelunasan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Customization & Download Modal */}
      {invoiceModal.isOpen && invoiceModal.booking && (
        <div className="fixed inset-0 z-60 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in border border-gray-100 flex flex-col max-h-[92vh]">
            {/* Header */}
            <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-cream/40 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#1a1a2e] text-[#C8A44E] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-accent uppercase tracking-wider block">
                    Dokumen Resmi PDF
                  </span>
                  <h3 className="font-bold text-base font-display text-primary">
                    Kustomisasi & Unduh Invoice PDF
                  </h3>
                  <p className="text-xs text-gray-500">
                    <span className="font-mono font-bold text-primary">
                      {invoiceModal.booking.code}
                    </span>{" "}
                    &bull; {invoiceModal.booking.guestName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setInvoiceModal((prev) => ({ ...prev, isOpen: false }))
                }
                className="p-1.5 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Issue Date Info */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs">
                <span className="text-gray-500 font-medium flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-accent" />
                  Tanggal Terbit Invoice (Tgl Booking):
                </span>
                <span className="font-bold text-primary">
                  {new Date(invoiceModal.booking.createdAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "Asia/Jakarta",
                  })}
                </span>
              </div>

              {/* Quick Copy from Buyer / Admin Notes if present */}
              {(invoiceModal.booking.notes || invoiceModal.booking.adminNotes) && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Referensi Catatan Pesanan:
                  </span>
                  {invoiceModal.booking.notes && (
                    <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/70 text-[11px] flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-amber-900 block">
                          Catatan Pembeli:
                        </span>
                        <p className="text-amber-800 italic mt-0.5 break-words">
                          &ldquo;{invoiceModal.booking.notes}&rdquo;
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceModal((prev) => ({
                            ...prev,
                            customNotes: `Catatan Tamu: ${prev.booking?.notes || ""}`,
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[10px] hover:bg-amber-100 transition-colors shrink-0 cursor-pointer"
                      >
                        Salin
                      </button>
                    </div>
                  )}
                  {invoiceModal.booking.adminNotes && (
                    <div className="p-2.5 rounded-xl bg-indigo-50/80 border border-indigo-200/70 text-[11px] flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-indigo-900 block">
                          Catatan Admin:
                        </span>
                        <p className="text-indigo-800 mt-0.5 break-words">
                          {invoiceModal.booking.adminNotes}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceModal((prev) => ({
                            ...prev,
                            customNotes: prev.booking?.adminNotes || "",
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-white border border-indigo-300 text-indigo-900 font-semibold text-[10px] hover:bg-indigo-100 transition-colors shrink-0 cursor-pointer"
                      >
                        Salin
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Custom Invoice Notes Textarea */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-primary">
                    Catatan & Keterangan di Invoice PDF
                  </label>
                  {invoiceModal.customNotes && (
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceModal((prev) => ({ ...prev, customNotes: "" }))
                      }
                      className="text-[11px] text-rose-600 hover:underline font-medium cursor-pointer"
                    >
                      Reset ke Default
                    </button>
                  )}
                </div>
                <textarea
                  rows={4}
                  value={invoiceModal.customNotes}
                  onChange={(e) =>
                    setInvoiceModal((prev) => ({
                      ...prev,
                      customNotes: e.target.value,
                    }))
                  }
                  placeholder="Kosongkan untuk menggunakan catatan default (Catatan Pembeli jika ada). Tuliskan catatan kustom di sini untuk ditampilkan pada bagian Catatan & Keterangan di Invoice PDF..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Catatan kustom ini menggantikan teks pada kotak &ldquo;Catatan &amp; Keterangan&rdquo; di hasil PDF.
                </p>
              </div>

              {/* Save to DB toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invoiceModal.saveToBooking}
                  onChange={(e) =>
                    setInvoiceModal((prev) => ({
                      ...prev,
                      saveToBooking: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs text-emerald-950 leading-snug">
                  <strong className="block">Simpan catatan kustom ke data reservasi</strong>
                  <span className="text-[11px] text-emerald-800">
                    Agar catatan ini juga otomatis sinkron saat tamu mengunduh PDF atau saat kirim ulang email voucher.
                  </span>
                </span>
              </label>
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-gray-100 flex items-center justify-end gap-2.5 bg-gray-50/50 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setInvoiceModal((prev) => ({ ...prev, isOpen: false }))
                }
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={invoiceModal.downloading}
                onClick={handleConfirmDownloadInvoice}
                className="px-5 py-2.5 rounded-xl bg-[#1a1a2e] text-white text-xs font-semibold hover:bg-[#252542] transition-colors flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
              >
                {invoiceModal.downloading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C8A44E]" />
                    <span>Menyiapkan PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[#C8A44E]" />
                    <span>Unduh Invoice PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bank Accounts Manager Modal (site_configs) */}
      <BankAccountsManagerModal
        isOpen={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
      />
    </div>
  );
}
