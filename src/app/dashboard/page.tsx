import { auth } from "@/lib/auth";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";
import { ShieldAlert } from "lucide-react";
import { AdminDashboard } from "@/components/dashboard/roles/admin-dashboard";
import { ManajerDashboard } from "@/components/dashboard/roles/manajer-dashboard";
import { MaintenanceDashboard } from "@/components/dashboard/roles/maintenance-dashboard";
import { MarketingDashboard } from "@/components/dashboard/roles/marketing-dashboard";
import { GuestDashboard } from "@/components/dashboard/roles/guest-dashboard";
import { getSiteContactConfig } from "@/lib/site-config";
import { getActiveUser } from "@/lib/auth-guard";
import { hasUserPermission } from "@/lib/rbac";

export const instant = false;

interface DashboardPageProps {
  searchParams?: Promise<{ denied?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  await connection();
  const session = await auth();
  if (!session?.user) return null;

  const params = searchParams ? await searchParams : {};
  const hasDeniedNotice = Boolean(params.denied);

  // Role & izin dari DB (bukan JWT yang bisa basi); akun nonaktif/dihapus dialihkan ke login.
  const me = await getActiveUser();
  if (!me) redirect("/login?error=deactivated");
  const role = me.role as Role;
  let dashboardView: React.ReactNode = null;

  // Data fetching optimized per role
  if (role === "ADMIN") {
    // Data beranda hanya dimuat bila user punya izin yang sesuai (izin kustom ADMIN dihormati).
    const canVilla = hasUserPermission(me, "villa:read");
    const canBooking = hasUserPermission(me, "booking:read");
    const canReports = hasUserPermission(me, "reports:view");
    const canUsers = hasUserPermission(me, "user:read");
    const canActivity = hasUserPermission(me, "activity:view");
    const [
      villaCount,
      bookingCount,
      userCount,
      pendingBookings,
      revenueResult,
      recentBookings,
      recentLogs,
      usersList,
    ] = await Promise.all([
      canVilla ? prisma.villas.count() : Promise.resolve(0),
      canBooking ? prisma.bookings.count() : Promise.resolve(0),
      canUsers ? prisma.users.count() : Promise.resolve(0),
      canBooking ? prisma.bookings.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
      canReports
        ? prisma.bookings.aggregate({
            where: {
              status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED", "DP", "DP_50"] },
            },
            _sum: { totalPrice: true },
          })
        : Promise.resolve({ _sum: { totalPrice: 0 } }),
      canBooking
        ? prisma.bookings.findMany({
            take: 5,
            orderBy: { createdAt: "desc" },
            include: { villa: { select: { name: true } } },
          })
        : Promise.resolve([]),
      canActivity
        ? prisma.activity_logs.findMany({
            take: 5,
            orderBy: { createdAt: "desc" },
            include: { user: { select: { name: true, role: true } } },
          })
        : Promise.resolve([]),
      canUsers
        ? prisma.users.findMany({
            select: { id: true, name: true, email: true, role: true, isActive: true },
            orderBy: { createdAt: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const adminData = {
      villaCount,
      bookingCount,
      userCount,
      pendingBookings,
      totalRevenue: revenueResult._sum.totalPrice || 0,
      recentBookings,
      recentLogs,
      usersList,
    };

    dashboardView = <AdminDashboard user={session.user} data={adminData} />;
  } else if (role === "MAINTENANCE") {
    const [
      activeTasksCount,
      cleaningCount,
      maintenanceCount,
      availableCount,
      tasksList,
      villasList,
    ] = await Promise.all([
      prisma.maintenance_tasks.count({ where: { isCompleted: false } }),
      prisma.villas.count({ where: { status: "CLEANING" } }),
      prisma.villas.count({ where: { status: "MAINTENANCE" } }),
      prisma.villas.count({ where: { status: "AVAILABLE" } }),
      prisma.maintenance_tasks.findMany({
        orderBy: [{ isCompleted: "asc" }, { dueDate: "asc" }],
        include: {
          villa: { select: { id: true, name: true, status: true } },
          assignedTo: { select: { name: true } },
        },
      }),
      prisma.villas.findMany({
        select: { id: true, name: true, status: true, location: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const maintenanceData = {
      activeTasksCount,
      cleaningCount,
      maintenanceCount,
      availableCount,
      tasksList,
      villasList,
    };

    dashboardView = <MaintenanceDashboard user={session.user} data={maintenanceData} />;
  } else if (role === "MARKETING") {
    const [
      activePromosCount,
      featuredVillasCount,
      testimonialsCount,
      ratingAggregate,
      promosList,
      testimonialsList,
    ] = await Promise.all([
      prisma.promos.count({ where: { isActive: true } }),
      prisma.villas.count({ where: { isFeatured: true } }),
      prisma.testimonials.count(),
      prisma.testimonials.aggregate({
        _avg: { rating: true },
      }),
      prisma.promos.findMany({
        orderBy: { createdAt: "desc" },
      }),
      prisma.testimonials.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const marketingData = {
      activePromosCount,
      featuredVillasCount,
      testimonialsCount,
      averageRating: ratingAggregate._avg.rating || 5.0,
      promosList,
      testimonialsList,
    };

    dashboardView = <MarketingDashboard user={session.user} data={marketingData} />;
  } else if (role === "GUEST") {
    // Data fetching for Guest customer portal
    const [guestBookings, dbUser, siteContact] = await Promise.all([
      prisma.bookings.findMany({
        where: {
          OR: [
            { userId: session.user.id },
            { guestEmail: { equals: session.user.email?.toLowerCase(), mode: "insensitive" } },
          ],
        },
        orderBy: { createdAt: "desc" },
        include: {
          villa: {
            select: {
              id: true,
              name: true,
              slug: true,
              location: true,
              images: true,
              checkInTime: true,
              checkOutTime: true,
              pricePerNight: true,
            },
          },
          addons: true,
        },
      }),
      prisma.users.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          avatar: true,
        },
      }),
      getSiteContactConfig(),
    ]);

    const guestData = {
      bookings: JSON.parse(JSON.stringify(guestBookings)),
      user: dbUser,
      siteName: siteContact.siteName,
      siteLogo: siteContact.siteLogo,
      contactPhone: siteContact.contactPhone1,
      contactEmail: siteContact.contactEmail,
    };

    dashboardView = (
      <GuestDashboard
        currentUser={{
          id: session.user.id || "",
          name: session.user.name || "Tamu",
          email: session.user.email || "",
        }}
        data={guestData}
      />
    );
  } else {
    // Default to MANAJER
  const [
    pendingBookingsCount,
    confirmedBookingsCount,
    availableVillasCount,
    cleaningVillasCount,
    pendingBookingsList,
    upcomingCheckIns,
    villasStatus,
  ] = await Promise.all([
    prisma.bookings.count({ where: { status: "PENDING" } }),
    prisma.bookings.count({ where: { status: { in: ["CONFIRMED", "DP", "DP_50"] } } }),
    prisma.villas.count({ where: { status: "AVAILABLE" } }),
    prisma.villas.count({ where: { status: "CLEANING" } }),
    prisma.bookings.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      include: { villa: { select: { name: true } } },
    }),
    prisma.bookings.findMany({
      where: { status: { in: ["CONFIRMED", "DP", "DP_50"] } },
      orderBy: { checkIn: "asc" },
      take: 5,
      include: {
        villa: { select: { name: true } },
        assignedTo: { select: { name: true } },
      },
    }),
    prisma.villas.findMany({
      select: {
        id: true,
        name: true,
        status: true,
        capacity: true,
        bedrooms: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const manajerData = {
    pendingBookingsCount,
    confirmedBookingsCount,
    availableVillasCount,
    cleaningVillasCount,
    pendingBookingsList,
    upcomingCheckIns,
    villasStatus,
  };

    dashboardView = <ManajerDashboard user={session.user} data={manajerData} />;
  }

  return (
    <div className="space-y-6">
      {hasDeniedNotice && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-start gap-3 text-amber-900 shadow-xs">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-semibold">Akses Terbatas</p>
            <p className="text-amber-800/80 mt-0.5">
              Akun Anda tidak memiliki izin untuk mengakses halaman atau fitur tersebut. Hubungi administrator jika Anda memerlukan akses tambahan.
            </p>
          </div>
        </div>
      )}
      {dashboardView}
    </div>
  );
}
