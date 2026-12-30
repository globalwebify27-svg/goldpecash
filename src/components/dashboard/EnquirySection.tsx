"use client";

import { useState, useEffect } from "react";
import { MessageSquare, Search, Phone, Check, RefreshCw, User, Calendar, Pencil, Trash2, X, Loader2 } from "lucide-react";
import { updateEnquiryStatus, updateEnquiry, deleteEnquiry } from "@/app/actions/enquiry";

export default function EnquirySection({ enquiries: initialEnquiries, userRole }: { enquiries: any[]; userRole?: string }) {
  const [enquiries, setEnquiries] = useState(initialEnquiries || []);
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "FOLLOWED_UP">("PENDING");
  const [search, setSearch] = useState("");
  const [editingEnquiry, setEditingEnquiry] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: "", mobile: "", message: "" });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Sync state with server props when they change (e.g., after router.refresh())
  useEffect(() => {
    setEnquiries(initialEnquiries || []);
  }, [initialEnquiries]);

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      const res = await updateEnquiryStatus(id, newStatus);
      if (res.success) {
        setEnquiries(enquiries.map((enq: any) => 
          enq.id === id ? { ...enq, status: newStatus } : enq
        ));
      } else {
        alert("Failed to update status");
      }
    } catch (err) {
      console.error(err);
      alert("Error updating status");
    }
  };

  const openEditModal = (enq: any) => {
    setEditingEnquiry(enq);
    setEditForm({
      name: enq.name || "",
      mobile: enq.mobile || "",
      message: enq.message || "",
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEnquiry) return;
    setSavingEdit(true);
    try {
      const res = await updateEnquiry(editingEnquiry.id, editForm);
      if (res.success) {
        setEnquiries(enquiries.map((enq: any) =>
          enq.id === editingEnquiry.id
            ? { ...enq, name: editForm.name.trim(), mobile: editForm.mobile.trim(), message: editForm.message.trim() }
            : enq
        ));
        setEditingEnquiry(null);
      } else {
        alert(res.error || "Failed to update enquiry");
      }
    } catch (err) {
      console.error(err);
      alert("Error updating enquiry");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this enquiry?")) return;
    setDeletingId(id);
    try {
      const res = await deleteEnquiry(id);
      if (res.success) {
        setEnquiries(enquiries.filter((enq: any) => enq.id !== id));
      } else {
        alert(res.error || "Failed to delete enquiry");
      }
    } catch (err) {
      console.error(err);
      alert("Error deleting enquiry");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredEnquiries = enquiries.filter((enq: any) => {
    const matchesFilter = filter === "ALL" ? true : enq.status === filter;
    const matchesSearch = 
      enq.name.toLowerCase().includes(search.toLowerCase()) ||
      enq.mobile.includes(search) ||
      enq.message.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <>
    <div id="enquiries" className="premium-card hover:!scale-100 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Customer Enquiries</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Track and follow up on shop enquiries.</p>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg w-full sm:w-auto">
          {[
            { id: "PENDING", label: "Pending" },
            { id: "FOLLOWED_UP", label: "Followed Up" },
            { id: "ALL", label: "All Enquiries" }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                filter === tab.id
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search enquiries..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 outline-none text-xs focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>
      </div>

      {/* Enquiries List */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-150 dark:border-slate-850 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Message</th>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-900">
            {filteredEnquiries.length > 0 ? (
              filteredEnquiries.map((enq: any) => (
                <tr key={enq.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/10 transition-colors">
                  <td className="py-4 px-4">
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {enq.name}
                    </p>
                    <p className="text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400" />
                      {enq.mobile}
                    </p>
                  </td>
                  <td className="py-4 px-4 max-w-xs md:max-w-sm truncate whitespace-pre-wrap text-slate-600 dark:text-slate-350">
                    {enq.message}
                  </td>
                  <td className="py-4 px-4 text-slate-500 whitespace-nowrap">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(enq.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                  </td>
                  <td className="py-4 px-4">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      enq.status === "PENDING"
                        ? "bg-amber-50 text-amber-600 dark:bg-amber-950/20"
                        : "bg-green-50 text-green-600 dark:bg-green-950/20"
                    }`}>
                      {enq.status === "PENDING" ? "Pending" : "Followed Up"}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {enq.status === "PENDING" ? (
                        <button
                          onClick={() => handleUpdateStatus(enq.id, "FOLLOWED_UP")}
                          className="py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-green-500 hover:text-green-500 hover:bg-green-50/10 font-bold transition-all text-[10px] flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Followed Up
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateStatus(enq.id, "PENDING")}
                          className="py-1 px-2.5 rounded-lg text-slate-400 hover:text-amber-500 font-bold transition-all text-[10px] flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Re-open
                        </button>
                      )}
                      <button
                        onClick={() => openEditModal(enq)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-primary hover:border-primary/50 transition-all"
                        title="Edit Enquiry"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {userRole === "SUPER_ADMIN" && (
                        <button
                          onClick={() => handleDelete(enq.id)}
                          disabled={deletingId === enq.id}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-500 hover:border-red-500/50 transition-all disabled:opacity-50"
                          title="Delete Enquiry"
                        >
                          {deletingId === enq.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-400 font-medium">
                  No enquiries found matching filters
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>

    {editingEnquiry && (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 duration-200">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">Edit Enquiry</h3>
            <button
              onClick={() => setEditingEnquiry(null)}
              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">Customer Name</label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">Mobile Number</label>
              <input
                type="tel"
                required
                value={editForm.mobile}
                onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">Enquiry Message</label>
              <textarea
                rows={3}
                required
                value={editForm.message}
                onChange={(e) => setEditForm({ ...editForm, message: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEnquiry(null)}
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}
    </>
  );
}
