"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Tier } from "@/app/types/subscription";

interface CommunityUser {
  _id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string;
  lastActive?: string;
  otpVerified?: boolean;
  source?: string;
}

interface Subscription {
  _id: string;
  userId: string;
  tierId: number;
  status: "active" | "expired" | "cancelled";
  startDate: string;
  endDate: string;
  paymentId?: string;
  autoRenew: boolean;
}

interface UserWithSubscription {
  _id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string; // Changed from Date to string
  lastActive?: string; // Changed from Date to optional string
  subscription?: {
    tierId: number;
    status: string;
    startDate: string; // Changed from Date to string
    endDate: string; // Changed from Date to string
    paymentId?: string;
    autoRenew: boolean;
  };
  totalSpent: number;
  activities: number;
  source?: string;
  otpVerified?: boolean;
}

export default function AdminUsers() {
  const [users, setUsers] = useState<UserWithSubscription[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserWithSubscription[]>([]);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [subscriptions, setSubscriptions] = useState<Map<string, Subscription>>(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTier, setSelectedTier] = useState<number | "all">("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<UserWithSubscription | null>(null);
  const [userStats, setUserStats] = useState({
    totalUsers: 0,
    activeSubscriptions: 0,
    freeUsers: 0,
    totalRevenue: 0,
  });

  useEffect(() => {
    Promise.all([fetchUsers(), fetchTiers(), fetchSubscriptions()]).then(() => {
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    applyFilters();
    calculateStats();
  }, [users, subscriptions, searchQuery, selectedTier, selectedStatus]);

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem("adminToken");
      const response = await fetch("/api/admin/community-users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) {
        setUsers(data.users);
      }
    } catch (err) {
      console.error("Error fetching users:", err);
    }
  };

  const fetchTiers = async () => {
    try {
      const token = localStorage.getItem("adminToken");
      const response = await fetch("/api/admin/tiers", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) setTiers(data.tiers);
    } catch (err) {
      console.error("Error fetching tiers:", err);
    }
  };

  const fetchSubscriptions = async () => {
    try {
      const token = localStorage.getItem("adminToken");
      const response = await fetch("/api/admin/subscriptions", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (data.success) {
        const subMap = new Map();
        data.subscriptions.forEach((sub: Subscription) => {
          subMap.set(sub.userId, sub);
        });
        setSubscriptions(subMap);
      }
    } catch (err) {
      console.error("Error fetching subscriptions:", err);
    }
  };

  const applyFilters = () => {
    let filtered = [...users];

    if (selectedTier !== "all") {
      filtered = filtered.filter((u) => {
        const sub = subscriptions.get(u._id);
        return sub?.tierId === selectedTier;
      });
    }

    if (selectedStatus !== "all") {
      filtered = filtered.filter((u) => {
        const sub = subscriptions.get(u._id);
        if (selectedStatus === "free") return !sub;
        return sub?.status === selectedStatus;
      });
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.name?.toLowerCase().includes(query) ||
          u.email?.toLowerCase().includes(query) ||
          u.phone?.includes(query) ||
          u._id.includes(query)
      );
    }

    setFilteredUsers(filtered);
  };

  const calculateStats = () => {
    let active = 0;
    let free = 0;
    let revenue = 0;

    users.forEach((user) => {
      const sub = subscriptions.get(user._id);
      if (sub) {
        if (sub.status === "active") {
          active++;
          const tier = tiers.find((t) => t.id === sub.tierId);
          if (tier) revenue += tier.price;
        }
      } else {
        free++;
      }
    });

    setUserStats({
      totalUsers: users.length,
      activeSubscriptions: active,
      freeUsers: free,
      totalRevenue: revenue,
    });
  };

  const getUserSubscription = (userId: string) => {
    return subscriptions.get(userId);
  };

  const getStatusColor = (status: string = "inactive") => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-700 border-green-200";
      case "expired":
        return "bg-red-100 text-red-700 border-red-200";
      case "cancelled":
        return "bg-yellow-100 text-yellow-700 border-yellow-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getTimeAgo = (dateString?: string) => {
    if (!dateString) return "Never";
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} min ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
    if (diffDays < 30) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
    return formatDate(dateString);
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
          <p className="mt-4 text-slate-600">Loading community users...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Community Members</h1>
          <p className="mt-2 text-slate-600">
            Total {userStats.totalUsers} member{userStats.totalUsers !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => {
              fetchUsers();
              fetchSubscriptions();
            }}
            className="flex items-center space-x-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:bg-slate-50"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>Refresh</span>
          </button>
          <button className="flex items-center space-x-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:bg-slate-50">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-4">
        <div className="rounded-lg bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Members</p>
              <p className="text-2xl font-semibold text-slate-900">{userStats.totalUsers}</p>
            </div>
          </div>
        </div>
        <div className="rounded-lg bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Active Subs</p>
              <p className="text-2xl font-semibold text-slate-900">{userStats.activeSubscriptions}</p>
            </div>
          </div>
        </div>
        <div className="rounded-lg bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Free Users</p>
              <p className="text-2xl font-semibold text-slate-900">{userStats.freeUsers}</p>
            </div>
          </div>
        </div>
        <div className="rounded-lg bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Monthly Revenue</p>
              <p className="text-2xl font-semibold text-slate-900">₹{userStats.totalRevenue}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg bg-white p-6 shadow-sm">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          <div className="md:col-span-2">
            <input
              type="text"
              placeholder="Search by name, email, phone, or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-4 py-2 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            value={selectedTier}
            onChange={(e) =>
              setSelectedTier(e.target.value === "all" ? "all" : Number(e.target.value))
            }
            className="rounded-md border border-slate-300 px-4 py-2 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All Tiers</option>
            {tiers.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {tier.name}
              </option>
            ))}
          </select>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="rounded-md border border-slate-300 px-4 py-2 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
            <option value="free">Free Tier</option>
          </select>
          <button
            onClick={() => {
              setSelectedTier("all");
              setSelectedStatus("all");
              setSearchQuery("");
            }}
            className="rounded-md border border-slate-300 px-4 py-2 text-slate-700 hover:bg-slate-50"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-lg bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Member</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Contact</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">
                  Subscription
                </th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Status</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Joined</th>
                {/* <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Last Active</th> */}
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-900">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredUsers.map((user) => {
                const subscription = getUserSubscription(user._id);
                const isFree = !subscription;

                return (
                  <tr key={user._id} className="transition-colors hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 font-bold text-white">
                          {user.name ? user.name.charAt(0).toUpperCase() : "?"}
                        </div>
                        <div>
                          <div className="font-medium text-slate-900">
                            {user.name || "Unnamed User"}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            ID: {user._id.slice(-8)}
                          </div>
                          {user.source && (
                            <div className="text-xs text-slate-400">Source: {user.source}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm">
                        <div>{user.email || "No email"}</div>
                        <div className="text-slate-500">{user.phone || "No phone"}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {!isFree && subscription ? (
                        <div>
                          <span
                            className={`inline-block rounded-full px-2 py-1 text-xs font-bold text-white ${
                              subscription.tierId === 1
                                ? "bg-slate-500"
                                : subscription.tierId === 2
                                  ? "bg-blue-500"
                                  : subscription.tierId === 3
                                    ? "bg-indigo-500"
                                    : "bg-indigo-500"
                            }`}
                          >
                            {tiers.find((t) => t.id === subscription.tierId)?.name ||
                              `Tier ${subscription.tierId}`}
                          </span>
                          {subscription.endDate && (
                            <div className="mt-1 text-xs text-slate-500">
                              {new Date(subscription.endDate) > new Date()
                                ? "Valid till: "
                                : "Expired: "}
                              {formatDate(subscription.endDate)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                          Free Tier
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {!isFree && subscription ? (
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-medium ${getStatusColor(subscription.status)}`}
                        >
                          {subscription.status}
                        </span>
                      ) : (
                        <span className="rounded-full border border-green-200 bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                          Free
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm">{formatDate(user.createdAt)}</td>
                    {/* <td className="px-6 py-4 text-sm text-slate-500">
                      {getTimeAgo(user.lastActive)}
                    </td> */}
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            if (subscription) {
                              setSelectedUser({
                                ...user,
                                subscription: {
                                  tierId: subscription.tierId,
                                  status: subscription.status,
                                  startDate: subscription.startDate,
                                  endDate: subscription.endDate,
                                  paymentId: subscription.paymentId,
                                  autoRenew: subscription.autoRenew,
                                },
                              });
                            } else {
                              setSelectedUser(user);
                            }
                          }}
                          className="text-blue-600 transition-colors hover:text-blue-800"
                          title="View Details"
                        >
                          View
                        </button>
                        <button
                          className="text-indigo-600 transition-colors hover:text-indigo-800"
                          title="Edit User"
                        >
                          Edit
                        </button>
                        {!isFree && (
                          <button
                            className="text-red-600 transition-colors hover:text-red-800"
                            title="Cancel Subscription"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <div className="text-sm text-slate-500">
            Showing 1 to {filteredUsers.length} of {users.length} members
          </div>
          <div className="flex gap-2">
            <button className="rounded-lg border px-3 py-1 transition-colors hover:bg-slate-50">
              Previous
            </button>
            <button className="rounded-lg bg-indigo-500 px-3 py-1 text-white">1</button>
            <button className="rounded-lg border px-3 py-1 transition-colors hover:bg-slate-50">
              2
            </button>
            <button className="rounded-lg border px-3 py-1 transition-colors hover:bg-slate-50">
              3
            </button>
            <button className="rounded-lg border px-3 py-1 transition-colors hover:bg-slate-50">
              Next
            </button>
          </div>
        </div>
      </div>

      {/* User Details Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white">
            <div className="p-8">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-2xl font-bold text-slate-900">Member Details</h2>
                <button
                  onClick={() => setSelectedUser(null)}
                  className="text-slate-400 transition-colors hover:text-slate-600"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              {/* User Profile Header */}
              <div className="mb-8 flex items-center gap-6">
                <div className="flex h-24 w-24 items-center justify-center rounded-lg bg-indigo-600 text-4xl font-bold text-white shadow-sm">
                  {selectedUser.name ? selectedUser.name.charAt(0).toUpperCase() : "?"}
                </div>
                <div>
                  <h3 className="text-2xl font-semibold text-slate-900">
                    {selectedUser.name || "Unnamed User"}
                  </h3>
                  <p className="mt-1 text-slate-500">{selectedUser.email || "No email provided"}</p>
                  <p className="text-slate-500">{selectedUser.phone || "No phone provided"}</p>
                  <div className="mt-2 flex gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
                      ID: {selectedUser._id}
                    </span>
                    {selectedUser.otpVerified && (
                      <span className="rounded-full bg-green-100 px-2 py-1 text-xs text-green-600">
                        Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="mb-8 grid grid-cols-2 gap-4">
                <div className="rounded-md bg-blue-50 p-4">
                  <div className="mb-1 text-sm text-blue-600">Joined</div>
                  <div className="text-lg font-bold text-slate-900">
                    {formatDate(selectedUser.createdAt)}
                  </div>
                </div>
                <div className="rounded-md bg-indigo-50 p-4">
                  <div className="mb-1 text-sm text-indigo-600">Last Active</div>
                  <div className="text-lg font-bold text-slate-900">
                    {getTimeAgo(selectedUser.lastActive)}
                  </div>
                </div>
                {selectedUser.subscription ? (
                  <>
                    <div className="rounded-md bg-green-50 p-4">
                      <div className="mb-1 text-sm text-green-600">Subscription</div>
                      <div className="text-lg font-bold text-slate-900">
                        {tiers.find((t) => t.id === selectedUser.subscription?.tierId)?.name}
                      </div>
                    </div>
                    <div className="rounded-md bg-indigo-50 p-4">
                      <div className="mb-1 text-sm text-indigo-600">Valid Until</div>
                      <div className="text-lg font-bold text-slate-900">
                        {formatDate(selectedUser.subscription.endDate)}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="col-span-2 rounded-md bg-slate-50 p-4">
                    <div className="mb-1 text-sm text-slate-600">Subscription</div>
                    <div className="text-lg font-bold text-slate-900">Free Tier User</div>
                  </div>
                )}
              </div>

              {/* Subscription Details */}
              {selectedUser.subscription && (
                <div className="mb-8">
                  <h4 className="mb-3 font-semibold text-slate-900">Subscription Details</h4>
                  <div className="space-y-3 rounded-md bg-slate-50 p-4">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Plan:</span>
                      <span className="font-medium">
                        {tiers.find((t) => t.id === selectedUser.subscription?.tierId)?.name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Status:</span>
                      <span
                        className={`rounded-full border px-2 py-1 text-xs font-medium ${getStatusColor(selectedUser.subscription.status)}`}
                      >
                        {selectedUser.subscription.status}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Start Date:</span>
                      <span>{formatDate(selectedUser.subscription.startDate)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">End Date:</span>
                      <span>{formatDate(selectedUser.subscription.endDate)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Auto Renew:</span>
                      <span
                        className={
                          selectedUser.subscription.autoRenew ? "text-green-600" : "text-slate-500"
                        }
                      >
                        {selectedUser.subscription.autoRenew ? "Yes" : "No"}
                      </span>
                    </div>
                    {selectedUser.subscription.paymentId && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">Payment ID:</span>
                        <span className="font-mono text-sm">
                          {selectedUser.subscription.paymentId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Activity Timeline */}
              <div>
                <h4 className="mb-3 font-semibold text-slate-900">Recent Activity</h4>
                <div className="rounded-md bg-slate-50 p-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 text-sm">
                      <div className="h-2 w-2 rounded-full bg-green-500"></div>
                      <span className="text-slate-600">Logged in</span>
                      <span className="ml-auto text-slate-400">
                        {getTimeAgo(selectedUser.lastActive)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                      <span className="text-slate-600">Joined community</span>
                      <span className="ml-auto text-slate-400">
                        {formatDate(selectedUser.createdAt)}
                      </span>
                    </div>
                    {selectedUser.otpVerified && (
                      <div className="flex items-center gap-3 text-sm">
                        <div className="h-2 w-2 rounded-full bg-indigo-500"></div>
                        <span className="text-slate-600">Verified phone number</span>
                        <span className="ml-auto text-slate-400">Verified</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-8 flex gap-3">
                <button className="flex-1 rounded-md bg-indigo-500 py-3 font-medium text-white transition-colors hover:bg-indigo-600">
                  Send Message
                </button>
                <button className="flex-1 rounded-md border border-slate-300 py-3 font-medium text-slate-700 transition-colors hover:bg-slate-50">
                  View History
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
