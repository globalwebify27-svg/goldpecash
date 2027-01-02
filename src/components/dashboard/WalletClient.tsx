"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Download,
  Building2,
  X,
  Loader2,
  Banknote,
  Smartphone,
  Landmark,
  FileCheck,
  CircleDollarSign,
  Pencil,
  Trash2,
} from "lucide-react";
import { addWalletFunds, updateWalletEntry, deleteWalletEntry } from "@/app/actions/wallet";
import { useRouter } from "next/navigation";

interface WalletClientProps {
  initialBranches: any[];
  initialLedger: any[];
  userRole: string;
  userBranchId?: string;
}

const PAYMENT_MODES = [
  { id: "CASH", label: "Cash", icon: Banknote },
  { id: "UPI", label: "UPI", icon: Smartphone },
  { id: "BANK_TRANSFER", label: "Bank Transfer", icon: Landmark },
  { id: "CHEQUE", label: "Cheque", icon: FileCheck },
  { id: "OTHER", label: "Other", icon: CircleDollarSign },
];

export default function WalletClient({
  initialBranches,
  initialLedger,
  userRole,
  userBranchId,
}: WalletClientProps) {
  const router = useRouter();
  const [branches, setBranches] = useState(initialBranches || []);
  const [ledger, setLedger] = useState(initialLedger || []);

  useEffect(() => {
    setBranches(initialBranches || []);
    setLedger(initialLedger || []);
  }, [initialBranches, initialLedger]);

  // Filters & Pagination
  const [typeFilter, setTypeFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 50;

  // Add / Edit Money Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    branchId: userBranchId || initialBranches[0]?.id || "",
    amount: "",
    paymentMode: "CASH",
    referenceNo: "",
    note: "",
  });

  const openAddMoneyModal = (presetBranchId?: string) => {
    setError("");
    setEditingEntry(null);
    setForm({
      branchId: presetBranchId || userBranchId || branches[0]?.id || "",
      amount: "",
      paymentMode: "CASH",
      referenceNo: "",
      note: "",
    });
    setIsModalOpen(true);
  };

  const openEditModal = (entry: any) => {
    setError("");
    setEditingEntry(entry);
    setForm({
      branchId: entry.branchId || "",
      amount: Number(entry.amount || 0).toLocaleString("en-IN"),
      paymentMode: entry.paymentMode || "CASH",
      referenceNo: entry.referenceNo || "",
      note: entry.note || "",
    });
    setIsModalOpen(true);
  };

  const handleDeleteEntry = async (entry: any) => {
    if (!confirm(`Delete ₹${Number(entry.amount || 0).toLocaleString("en-IN")} added to ${entry.branchName}?`)) {
      return;
    }
    setDeletingId(entry.id);
    try {
      const res = await deleteWalletEntry(entry.id);
      if (!res.success) {
        alert(res.error || "Failed to delete entry");
      } else {
        router.refresh();
      }
    } catch (err: any) {
      alert(err.message || "Error deleting entry");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const numAmount = parseFloat(form.amount.replace(/,/g, ""));
    if (isNaN(numAmount) || numAmount <= 0) {
      setError("Please enter a valid amount greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const res = editingEntry
        ? await updateWalletEntry(editingEntry.id, {
            branchId: form.branchId,
            amount: numAmount,
            paymentMode: form.paymentMode,
            referenceNo: form.referenceNo,
            note: form.note,
          })
        : await addWalletFunds({
            branchId: form.branchId,
            amount: numAmount,
            paymentMode: form.paymentMode,
            referenceNo: form.referenceNo,
            note: form.note,
          });

      if (!res.success) {
        setError(res.error || "Failed to save.");
        return;
      }

      setIsModalOpen(false);
      setEditingEntry(null);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setSaving(false);
    }
  };

  const filteredLedger = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return ledger.filter((item) => {
      if (typeFilter !== "ALL" && item.type !== typeFilter) return false;
      if (branchFilter !== "ALL" && item.branchId !== branchFilter) return false;
      if (modeFilter !== "ALL" && item.paymentMode !== modeFilter) return false;
      if (q) {
        const matches =
          String(item.branchName || "").toLowerCase().includes(q) ||
          String(item.note || "").toLowerCase().includes(q) ||
          String(item.referenceNo || "").toLowerCase().includes(q) ||
          String(item.transactionNumber || "").toLowerCase().includes(q) ||
          String(item.createdByName || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [ledger, typeFilter, branchFilter, modeFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, branchFilter, modeFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredLedger.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLedger = filteredLedger.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Scoped Summary Totals
  const scopedBranches =
    branchFilter === "ALL" ? branches : branches.filter((b) => b.id === branchFilter);
  const totalWalletBalance = scopedBranches.reduce(
    (sum, b) => sum + Number(b.walletBalance || 0),
    0
  );
  const totalCredits = ledger
    .filter((i) => i.type === "CREDIT" && (branchFilter === "ALL" || i.branchId === branchFilter))
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const totalDebits = ledger
    .filter((i) => i.type === "DEBIT" && (branchFilter === "ALL" || i.branchId === branchFilter))
    .reduce((sum, i) => sum + Number(i.amount || 0), 0);

  const handleExportCSV = () => {
    const headers = [
      "Date",
      "Branch",
      "Type",
      "Amount (INR)",
      "Payment Mode",
      "Reference / UTR",
      "Note",
      "Transaction No",
      "Added By",
    ];
    const csvContent = [
      headers.join(","),
      ...filteredLedger.map((item) =>
        [
          `"${new Date(item.createdAt).toLocaleString("en-IN")}"`,
          `"${String(item.branchName || "").replace(/"/g, '""')}"`,
          `"${item.type}"`,
          `"${Number(item.amount || 0).toFixed(2)}"`,
          `"${item.paymentMode || ""}"`,
          `"${String(item.referenceNo || "").replace(/"/g, '""')}"`,
          `"${String(item.note || "").replace(/"/g, '""')}"`,
          `"${String(item.transactionNumber || "").replace(/"/g, '""')}"`,
          `"${String(item.createdByName || "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `wallet_ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      <div className="space-y-8 animate-in fade-in duration-700">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Shop Wallet</h1>
            <p className="text-slate-500 dark:text-slate-400">
              Manage branch wallet funds, top-ups from Super Admin, and automatic purchase deductions.
            </p>
          </div>
          <button
            onClick={() => openAddMoneyModal()}
            className="btn-primary py-2.5 px-5 text-xs flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Money to Wallet
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="premium-card">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 rounded-xl bg-primary/10 text-primary">
                <Wallet className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-primary/10 text-primary">
                Current Balance
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Available Shop Wallet</p>
            <p
              className={`text-3xl font-bold mt-1 ${
                totalWalletBalance < 0 ? "text-red-500" : "text-slate-900 dark:text-white"
              }`}
            >
              ₹{totalWalletBalance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
          </div>

          <div className="premium-card">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 rounded-xl bg-green-500/10 text-green-600 dark:text-green-400">
                <ArrowDownLeft className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-green-500/10 text-green-600 dark:text-green-400">
                Credits
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Total Money Added</p>
            <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">
              ₹{totalCredits.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
          </div>

          <div className="premium-card">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <ArrowUpRight className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                Debits
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">Total Purchase Payouts</p>
            <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">
              ₹{totalDebits.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>

        {/* Branch Wallets Grid (Super Admin sees all branches) */}
        {branches.length > 1 && (
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
              Branch Wallet Balances
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map((branch) => {
                const bal = Number(branch.walletBalance || 0);
                return (
                  <div
                    key={branch.id}
                    className="premium-card !p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                        <Building2 className="w-3.5 h-3.5 shrink-0 text-primary" />
                        {branch.name}
                      </p>
                      <p
                        className={`text-lg font-bold mt-1 ${
                          bal < 0 ? "text-red-500" : "text-slate-900 dark:text-white"
                        }`}
                      >
                        ₹{bal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <button
                      onClick={() => openAddMoneyModal(branch.id)}
                      className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground text-xs font-bold transition-all shrink-0 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Wallet Ledger Table */}
        <div className="premium-card !p-0 overflow-hidden">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row justify-between gap-4">
            <div className="flex flex-wrap bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg gap-0.5">
              {[
                { id: "ALL", label: "All Entries" },
                { id: "CREDIT", label: "Money Added" },
                { id: "DEBIT", label: "Purchase Payouts" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setTypeFilter(tab.id as any)}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                    typeFilter === tab.id
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search note, ref, txn..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {userRole === "SUPER_ADMIN" && (
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="ALL">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="ALL">All Modes</option>
                {PAYMENT_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <button
                onClick={handleExportCSV}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-900/50 text-[10px] uppercase font-bold text-slate-400 tracking-widest">
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Branch</th>
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4">Mode & Ref</th>
                  <th className="px-6 py-4">Details</th>
                  <th className="px-6 py-4 text-right">Amount</th>
                  {userRole === "SUPER_ADMIN" && <th className="px-6 py-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginatedLedger.length > 0 ? (
                  paginatedLedger.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-slate-500">
                        {new Date(item.createdAt).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-6 py-4 font-semibold text-slate-800 dark:text-slate-200">
                        {item.branchName}
                      </td>
                      <td className="px-6 py-4">
                        {item.type === "CREDIT" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[10px] font-bold">
                            <ArrowDownLeft className="w-3 h-3" />
                            Added
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-bold">
                            <ArrowUpRight className="w-3 h-3" />
                            Payout
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">
                          {String(item.paymentMode || "CASH").replace("_", " ")}
                        </span>
                        {item.referenceNo && (
                          <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                            Ref: {item.referenceNo}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 max-w-xs">
                        <p className="text-slate-700 dark:text-slate-300 font-medium">
                          {item.note || (item.transactionNumber ? `Txn ${item.transactionNumber}` : "-")}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          By {item.createdByName || "System"}
                        </p>
                      </td>
                      <td
                        className={`px-6 py-4 text-right font-bold whitespace-nowrap ${
                          item.type === "CREDIT"
                            ? "text-green-600 dark:text-green-400"
                            : "text-red-500"
                        }`}
                      >
                        {item.type === "CREDIT" ? "+" : "-"}₹
                        {Number(item.amount || 0).toLocaleString("en-IN", {
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      {userRole === "SUPER_ADMIN" && (
                        <td className="px-6 py-4 text-right">
                          {item.type === "CREDIT" ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openEditModal(item)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-primary hover:border-primary/50 transition-all"
                                title="Edit Entry"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteEntry(item)}
                                disabled={deletingId === item.id}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-500 hover:border-red-500/50 transition-all disabled:opacity-50"
                                title="Delete Entry"
                              >
                                {deletingId === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Auto</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={userRole === "SUPER_ADMIN" ? 7 : 6} className="px-6 py-12 text-center text-slate-500 italic">
                      No wallet transactions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm">
            <p className="text-slate-500">
              Showing{" "}
              {filteredLedger.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredLedger.length)} of {filteredLedger.length}{" "}
              entries
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  Previous
                </button>
                <span className="text-xs font-semibold text-slate-500 px-2">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Money Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {editingEntry ? "Edit Wallet Entry" : "Add Money to Shop Wallet"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingEntry ? "Update amount, branch, mode, or details." : "Record funds sent by Super Admin / Head Office."}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMoney} className="p-5 space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 text-red-600 text-xs font-semibold">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-500">Branch</label>
                {userRole === "SUPER_ADMIN" && branches.length > 0 ? (
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold outline-none focus:ring-2 focus:ring-primary"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} (₹{Number(b.walletBalance || 0).toLocaleString("en-IN")})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    disabled
                    value={branches.find((b) => b.id === form.branchId)?.name || "My Branch"}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 text-sm font-semibold cursor-not-allowed"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Amount (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="e.g., 2,00,000"
                  value={form.amount}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9.]/g, "");
                    const parts = raw.split(".");
                    const intPart = parts[0] ? Number(parts[0]).toLocaleString("en-IN") : "";
                    const formatted = parts.length > 1 ? `${intPart}.${parts[1].slice(0, 2)}` : intPart;
                    setForm({ ...form, amount: formatted });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold outline-none focus:ring-2 focus:ring-primary"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { label: "₹1 Lakh", value: 100000 },
                    { label: "₹2 Lakh", value: 200000 },
                    { label: "₹4 Lakh", value: 400000 },
                    { label: "₹5 Lakh", value: 500000 },
                    { label: "₹10 Lakh", value: 1000000 },
                  ].map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setForm({ ...form, amount: preset.value.toLocaleString("en-IN") })}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                        Number(form.amount.replace(/,/g, "")) === preset.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-primary/50 hover:text-primary"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Payment Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_MODES.map((mode) => {
                    const Icon = mode.icon;
                    const active = form.paymentMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setForm({ ...form, paymentMode: mode.id })}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Reference / UTR / Cheque No. (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., UTR123456789"
                  value={form.referenceNo}
                  onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-500">
                  Note / Remark (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Sent by Super Admin for today's purchases"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary px-5 py-2 text-xs flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {saving ? "Saving..." : editingEntry ? "Save Changes" : "Add Money"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
