"use server";

import db from "@/lib/db";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { resolveBranchId } from "./transaction";

export async function saveEnquiry(data: { name: string, mobile: string, message: string, branchId: string, createdBy: string }) {
  try {
    const { name, mobile, message } = data;
    const id = crypto.randomUUID();

    // Server-side session verification to enforce user's branch
    const session = await auth();
    const userRole = (session?.user as any)?.role;
    let targetBranchId = data.branchId;
    if (userRole !== "SUPER_ADMIN" && session?.user) {
      targetBranchId = (session.user as any).branchId;
    }
    const branchId = await resolveBranchId(targetBranchId);
    const createdBy = session?.user?.id || data.createdBy || "SYSTEM";

    await db.query(
      "INSERT INTO Enquiry (id, name, mobile, message, status, branchId, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [id, name, mobile, message, "PENDING", branchId, createdBy]
    );

    revalidatePath("/dashboard");
    revalidatePath("/enquiries");
    return { success: true, id };
  } catch (error: any) {
    console.error("Error saving enquiry:", error);
    return { success: false, error: error.message };
  }
}

export async function updateEnquiryStatus(id: string, status: string) {
  try {
    await db.query(
      "UPDATE Enquiry SET status = ?, nextFollowUpAt = CASE WHEN ? = 'PENDING' THEN NULL ELSE nextFollowUpAt END, updatedAt = NOW(3) WHERE id = ?",
      [status, status, id]
    );

    revalidatePath("/dashboard");
    revalidatePath("/enquiries");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating enquiry status:", error);
    return { success: false, error: error.message };
  }
}

export async function logEnquiryFollowUp(
  id: string,
  data: {
    note: string;
    action: "SCHEDULE" | "COMPLETE";
    nextFollowUpAt?: string;
  }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Unauthorized" };
    }

    const note = data.note.trim();
    if (!note) {
      return { success: false, error: "Please enter what the customer said." };
    }

    if (data.action === "SCHEDULE") {
      if (!data.nextFollowUpAt) {
        return { success: false, error: "Please select the next follow-up date and time." };
      }
      const nextDate = new Date(data.nextFollowUpAt);
      if (isNaN(nextDate.getTime())) {
        return { success: false, error: "Invalid follow-up date." };
      }

      await db.query(
        `UPDATE Enquiry
         SET status = 'FOLLOW_UP_SCHEDULED',
             followUpNote = ?,
             nextFollowUpAt = ?,
             lastFollowedUpAt = NOW(3),
             updatedAt = NOW(3)
         WHERE id = ?`,
        [note, nextDate, id]
      );
    } else {
      await db.query(
        `UPDATE Enquiry
         SET status = 'FOLLOWED_UP',
             followUpNote = ?,
             nextFollowUpAt = NULL,
             lastFollowedUpAt = NOW(3),
             updatedAt = NOW(3)
         WHERE id = ?`,
        [note, id]
      );
    }

    revalidatePath("/dashboard");
    revalidatePath("/enquiries");
    return { success: true };
  } catch (error: any) {
    console.error("Error logging enquiry follow-up:", error);
    return { success: false, error: error.message };
  }
}

export async function updateEnquiry(
  id: string,
  data: { name: string; mobile: string; message: string }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Unauthorized" };
    }

    const userRole = (session.user as any)?.role;
    const userBranchId = (session.user as any)?.branchId;
    const name = data.name.trim();
    const mobile = data.mobile.trim();
    const message = data.message.trim();

    if (!name || !mobile || !message) {
      return { success: false, error: "Name, mobile, and message are required." };
    }

    if (userRole === "SUPER_ADMIN") {
      await db.query(
        "UPDATE Enquiry SET name = ?, mobile = ?, message = ?, updatedAt = NOW(3) WHERE id = ?",
        [name, mobile, message, id]
      );
    } else {
      await db.query(
        "UPDATE Enquiry SET name = ?, mobile = ?, message = ?, updatedAt = NOW(3) WHERE id = ? AND branchId = ?",
        [name, mobile, message, id, userBranchId]
      );
    }

    revalidatePath("/dashboard");
    revalidatePath("/enquiries");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating enquiry:", error);
    return { success: false, error: error.message };
  }
}

export async function deleteEnquiry(id: string) {
  try {
    const session = await auth();
    if (!session?.user || (session.user as any)?.role !== "SUPER_ADMIN") {
      return { success: false, error: "Unauthorized: Only Super Admin can delete enquiries." };
    }

    await db.query("DELETE FROM Enquiry WHERE id = ?", [id]);

    revalidatePath("/dashboard");
    revalidatePath("/enquiries");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting enquiry:", error);
    return { success: false, error: error.message };
  }
}
