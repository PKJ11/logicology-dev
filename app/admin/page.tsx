"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Stats {
  totalUsers: number;
  activeSubscriptions: number;
  totalRevenue: number;
  contentItems: number;
  worksheets: number;
  videos: number;
  games: number;
  assessments: number;
  wordwall: number;
  mindstamp: number;
  externalLinks: number;
}

interface Activity {
  id: string;
  user: string;
  action: string;
  details: string;
  time: string;
  timestamp: Date;
  tier?: number;
  type?: string;
}

interface TierStats {
  id: number;
  name: string;
  subscribers: number;
  revenue: number;
  color: string;
}

type DateRange = "today" | "week" | "month" | "year";

const RANGE_LABELS: Record<DateRange, string> = {
  today: "Today",
  week: "Week",
  month: "Month",
  year: "Year",
};

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentActivities, setRecentActivities] = useState<Activity[]>([]);
  const [tierStats, setTierStats] = useState<TierStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>("month");
  const router = useRouter();

  const fetchDashboardData = useCallback(async () => {
    try {
      const token = localStorage.getItem("adminToken");
      if (!token) {
        router.push("/admin/login");
        return;
      }

      const response = await fetch(`/api/admin/stats?range=${dateRange}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (data.success) {
        setStats(data.stats);
        setRecentActivities(data.recentActivities);
        setTierStats(data.tierStats);
        setError(null);
      } else {
        setError(data.error || "Failed to fetch dashboard data");
      }
    } catch (err) {
      setError("Network error. Please try again.");
      console.error("Error fetching dashboard data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, router]);

  useEffect(() => {
    fetchDashboardData();
    // Refresh data every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="max-w-sm text-center">
          <h3 className="text-base font-semibold text-slate-900">Could not load the dashboard</h3>
          <p className="mb-4 mt-1 text-sm text-slate-500">{error}</p>
          <button
            onClick={fetchDashboardData}
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const contentTotal = stats?.contentItems || 0;
  const activeSubs = stats?.activeSubscriptions || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Overview of users, subscriptions and content.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            {(Object.keys(RANGE_LABELS) as DateRange[]).map((range) => (
              <button
                key={range}
                onClick={() => setDateRange(range)}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  dateRange === range
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {RANGE_LABELS[range]}
              </button>
            ))}
          </div>
          <Link
            href="/admin/content/upload"
            className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Add content
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total users" value={(stats?.totalUsers || 0).toLocaleString("en-IN")} />
        <StatCard title="Active subscriptions" value={activeSubs.toLocaleString("en-IN")} />
        <StatCard title="Revenue" value={`₹${(stats?.totalRevenue || 0).toLocaleString("en-IN")}`} />
        <StatCard title="Content items" value={contentTotal.toLocaleString("en-IN")} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Content distribution" meta={`${contentTotal} items`}>
          <div className="space-y-4">
            <ProgressBar label="Worksheets" value={stats?.worksheets || 0} total={contentTotal} />
            <ProgressBar label="Wordwall games" value={stats?.wordwall || 0} total={contentTotal} />
            <ProgressBar label="Mindstamp videos" value={stats?.mindstamp || 0} total={contentTotal} />
            <ProgressBar label="Games" value={stats?.games || 0} total={contentTotal} />
            <ProgressBar label="Assessments" value={stats?.assessments || 0} total={contentTotal} />
            <ProgressBar label="External links" value={stats?.externalLinks || 0} total={contentTotal} />
          </div>
        </Panel>

        <Panel title="Tier performance" meta={`${activeSubs} active`}>
          {tierStats.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No tier data</p>
          ) : (
            <div className="space-y-4">
              {tierStats.map((tier) => (
                <ProgressBar
                  key={tier.id}
                  label={tier.name}
                  value={tier.subscribers}
                  total={activeSubs}
                  suffix={`subs · ₹${tier.revenue.toLocaleString("en-IN")}`}
                />
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="Recent activity">
            {recentActivities.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No recent activity</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentActivities.map((activity) => (
                  <li key={activity.id} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{activity.user}</p>
                      <p className="truncate text-sm text-slate-500">
                        {activity.action}
                        {activity.details && (
                          <span className="text-slate-400"> · {activity.details}</span>
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">{activity.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Quick actions">
          <div className="divide-y divide-slate-100">
            <QuickAction href="/admin/orders" label="View orders" />
            <QuickAction href="/admin/content/upload" label="Upload content" />
            <QuickAction href="/admin/content?type=worksheet" label="Add worksheet" />
            <QuickAction href="/admin/content?type=mindstamp" label="Add video" />
            <QuickAction href="/admin/tiers" label="Manage tiers" />
            <QuickAction href="/admin/users" label="View users" />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Panel({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="h-full rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {meta && <span className="text-xs text-slate-500">{meta}</span>}
      </div>
      {children}
    </section>
  );
}

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}

function ProgressBar({
  label,
  value,
  total,
  suffix = "items",
}: {
  label: string;
  value: number;
  total: number;
  suffix?: string;
}) {
  const percentage = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="tabular-nums text-slate-500">
          {value} {suffix}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100">
        <div
          className="h-1.5 rounded-full bg-indigo-600 transition-all duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function QuickAction({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between py-2.5 text-sm font-medium text-slate-700 hover:text-indigo-600"
    >
      {label}
      <span aria-hidden="true" className="text-slate-400">
        →
      </span>
    </Link>
  );
}
