"use client";

import { useState, useEffect } from "react";
import { MessageSquare, Search, Phone, Check, RefreshCw, User, Calendar, Pencil, Trash2, X, Loader2, CalendarClock, Building2 } from "lucide-react";
import { updateEnquiryStatus, updateEnquiry, deleteEnquiry, logEnquiryFollowUp } from "@/app/actions/enquiry";

export default function EnquirySection({ enquiries: initialEnquiries, userRole }: { enquiries: any[]; userRole?: string }) {
  const [enquiries, setEnquiries] = useState(initialEnquiries || []);
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "FOLLOW_UP_SCHEDULED" | "FOLLOWED_UP">("PENDING");
  const [search, setSearch] = useState("");
  const [editingEnquiry, setEditingEnquiry] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: "", mobile: "", message: "" });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [followUpEnquiry, setFollowUpEnquiry] = useState<any>(null);
  const [followUpForm, setFollowUpForm] = useState<{
    note: string;
    action: "SCHEDULE" | "COMPLETE";
    nextFollowUpAt: string;
  }>({
    note: "",
    action: "SCHEDULE",
    nextFollowUpAt: "",
  });
  const [savingFollowUp, setSavingFollowUp] = useState(false);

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

  const openFollowUpModal = (enq: any) => {
    setFollowUpEnquiry(enq);
    const defaultNext = enq.nextFollowUpAt
      ? new Date(new Date(enq.nextFollowUpAt).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
      : "";
    setFollowUpForm({
      note: enq.followUpNote || "",
      action: enq.status === "FOLLOW_UP_SCHEDULED" ? "SCHEDULE" : "SCHEDULE",
      nextFollowUpAt: defaultNext,
    });
  };

  const handleSaveFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpEnquiry) return;
    setSavingFollowUp(true);
    try {
      const res = await logEnquiryFollowUp(followUpEnquiry.id, followUpForm);
      if (res.success) {
        const nextStatus = followUpForm.action === "SCHEDULE" ? "FOLLOW_UP_SCHEDULED" : "FOLLOWED_UP";
        setEnquiries(enquiries.map((enq: any) =>
          enq.id === followUpEnquiry.id
            ? {
                ...enq,
                status: nextStatus,
                followUpNote: followUpForm.note.trim(),
                nextFollowUpAt: followUpForm.action === "SCHEDULE" ? new Date(followUpForm.nextFollowUpAt).toISOString() : null,
                lastFollowedUpAt: new Date().toISOString(),
              }
            : enq
        ));
        setFollowUpEnquiry(null);
      } else {
        alert(res.error || "Failed to save follow-up");
      }
    } catch (err) {
      console.error(err);
      alert("Error saving follow-up");
    } finally {
      setSavingFollowUp(false);
    }
  };

  const pendingCount = enquiries.filter((e: any) => e.status === "PENDING").length;
  const scheduledCount = enquiries.filter((e: any) => e.status === "FOLLOW_UP_SCHEDULED").length;
  const followedUpCount = enquiries.filter((e: any) => e.status === "FOLLOWED_UP").length;

  const filteredEnquiries = enquiries.filter((enq: any) => {
    const matchesFilter = filter === "ALL" ? true : enq.status === filter;
    const matchesSearch = 
      enq.name.toLowerCase().includes(search.toLowerCase()) ||
      enq.mobile.includes(search) ||
      enq.message.toLowerCase().includes(search.toLowerCase()) ||
      (enq.followUpNote || "").toLowerCase().includes(search.toLowerCase()) ||
      (enq.branchName || "").toLowerCase().includes(search.toLowerCase());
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
        <div className="flex flex-wrap bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg w-full sm:w-auto gap-0.5">
          {[
            { id: "PENDING", label: "Pending", count: pendingCount },
            { id: "FOLLOW_UP_SCHEDULED", label: "Pending Follow-ups", count: scheduledCount },
            { id: "FOLLOWED_UP", label: "Followed Up", count: followedUpCount },
            { id: "ALL", label: "All Enquiries", count: enquiries.length }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                filter === tab.id
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                filter === tab.id
                  ? "bg-primary/15 text-primary"
                  : "bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}>
                {tab.count}
              </span>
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
                    {enq.branchName && (
                      <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-1">
                        <Building2 className="w-3 h-3" />
                        {enq.branchName}
                      </p>
                    )}
                  </td>
                  <td className="py-4 px-4 max-w-xs md:max-w-sm whitespace-pre-wrap text-slate-600 dark:text-slate-350 space-y-1.5">
                    <p>{enq.message}</p>
                    {enq.followUpNote && (
                      <p className="text-[11px] bg-slate-100 dark:bg-slate-800/70 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                        <span className="font-bold text-slate-500 dark:text-slate-400">Customer said: </span>
                        {enq.followUpNote}
                      </p>
                    )}
                    {enq.nextFollowUpAt && (
                      <p className={`text-[11px] font-semibold flex items-center gap-1 ${
                        new Date(enq.nextFollowUpAt) <= new Date()
                          ? "text-red-500"
                          : "text-primary"
                      }`}>
                        <CalendarClock className="w-3.5 h-3.5" />
                        Next follow-up: {new Date(enq.nextFollowUpAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    )}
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
                        : enq.status === "FOLLOW_UP_SCHEDULED"
                        ? "bg-blue-50 text-blue-600 dark:bg-blue-950/20"
                        : "bg-green-50 text-green-600 dark:bg-green-950/20"
                    }`}>
                      {enq.status === "PENDING"
                        ? "Pending"
                        : enq.status === "FOLLOW_UP_SCHEDULED"
                        ? "Follow-up Scheduled"
                        : "Followed Up"}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {enq.status !== "FOLLOWED_UP" ? (
                        <button
                          onClick={() => openFollowUpModal(enq)}
                          className="py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-primary hover:text-primary font-bold transition-all text-[10px] flex items-center justify-center gap-1.5"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          Follow Up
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

    {followUpEnquiry && (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 duration-200">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Log Follow-up</h3>
              <p className="text-xs text-slate-500">{followUpEnquiry.name} • {followUpEnquiry.mobile}</p>
            </div>
            <button
              onClick={() => setFollowUpEnquiry(null)}
              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSaveFollowUp} className="p-5 space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase text-slate-500">What Customer Said (Follow-up Note)</label>
              <textarea
                rows={3}
                required
                placeholder="e.g., Customer asked to call tomorrow after 2 PM, will bring bill..."
                value={followUpForm.note}
                onChange={(e) => setFollowUpForm({ ...followUpForm, note: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase text-slate-500">Outcome</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFollowUpForm({ ...followUpForm, action: "SCHEDULE" })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    followUpForm.action === "SCHEDULE"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  Schedule Next
                </button>
                <button
                  type="button"
                  onClick={() => setFollowUpForm({ ...followUpForm, action: "COMPLETE" })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    followUpForm.action === "COMPLETE"
                      ? "border-green-500 bg-green-500/10 text-green-600 dark:text-green-400"
                      : "border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  Mark Followed Up
                </button>
              </div>
            </div>

            {followUpForm.action === "SCHEDULE" && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-500">Next Follow-up Date & Time</label>
                <input
                  type="datetime-local"
                  required
                  value={followUpForm.nextFollowUpAt}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, nextFollowUpAt: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFollowUpEnquiry(null)}
                disabled={savingFollowUp}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingFollowUp}
                className="btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                {savingFollowUp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {savingFollowUp ? "Saving..." : followUpForm.action === "SCHEDULE" ? "Schedule Follow-up" : "Complete Follow-up"}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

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
