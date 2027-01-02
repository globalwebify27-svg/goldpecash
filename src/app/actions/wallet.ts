"use server";

import db from "@/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";

export async function addWalletFunds(data: {
  branchId: string;
  amount: number;
  paymentMode: string;
  referenceNo?: string;
  note?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Unauthorized" };
    }

    const userRole = (session.user as any)?.role;
    const userBranchId = (session.user as any)?.branchId;
    const targetBranchId = userRole === "SUPER_ADMIN" ? data.branchId : userBranchId;

    if (!targetBranchId) {
      return { success: false, error: "Branch is required." };
    }

    const amount = Number(data.amount);
    if (isNaN(amount) || amount <= 0) {
      return { success: false, error: "Please enter a valid amount greater than 0." };
    }

    const allowedModes = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"];
    const paymentMode = allowedModes.includes(data.paymentMode) ? data.paymentMode : "CASH";
    const referenceNo = data.referenceNo?.trim() || null;
    const note = data.note?.trim() || "Funds added to shop wallet";

    await db.query(
      "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) + ?, updatedAt = NOW(3) WHERE id = ?",
      [amount, targetBranchId]
    );

    const id = crypto.randomUUID();
    await db.query(
      `INSERT INTO WalletTransaction (id, branchId, type, amount, paymentMode, referenceNo, note, createdBy)
       VALUES (?, ?, 'CREDIT', ?, ?, ?, ?, ?)`,
      [id, targetBranchId, amount, paymentMode, referenceNo, note, session.user.id || "SYSTEM"]
    );

    revalidatePath("/wallet");
    revalidatePath("/dashboard");
    revalidatePath("/branches");
    revalidatePath("/reports");
    return { success: true, id };
  } catch (error: any) {
    console.error("Error adding wallet funds:", error);
    return { success: false, error: error.message || "Failed to add funds" };
  }
}

export async function updateWalletEntry(
  id: string,
  data: {
    branchId: string;
    amount: number;
    paymentMode: string;
    referenceNo?: string;
    note?: string;
  }
) {
  try {
    const session = await auth();
    if (!session?.user || (session.user as any)?.role !== "SUPER_ADMIN") {
      return { success: false, error: "Unauthorized: Only Super Admin can edit wallet entries." };
    }

    const amount = Number(data.amount);
    if (isNaN(amount) || amount <= 0) {
      return { success: false, error: "Please enter a valid amount greater than 0." };
    }

    const [rows] = await db.query("SELECT * FROM WalletTransaction WHERE id = ?", [id]);
    const existing = (rows as any[])[0];
    if (!existing) {
      return { success: false, error: "Wallet entry not found." };
    }
    if (existing.type !== "CREDIT") {
      return { success: false, error: "Purchase payout entries cannot be edited directly." };
    }

    const allowedModes = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"];
    const paymentMode = allowedModes.includes(data.paymentMode) ? data.paymentMode : "CASH";
    const referenceNo = data.referenceNo?.trim() || null;
    const note = data.note?.trim() || "Funds added to shop wallet";
    const oldAmount = Number(existing.amount || 0);
    const targetBranchId = data.branchId || existing.branchId;

    if (targetBranchId === existing.branchId) {
      const diff = amount - oldAmount;
      await db.query(
        "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) + ?, updatedAt = NOW(3) WHERE id = ?",
        [diff, targetBranchId]
      );
    } else {
      await db.query(
        "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) - ?, updatedAt = NOW(3) WHERE id = ?",
        [oldAmount, existing.branchId]
      );
      await db.query(
        "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) + ?, updatedAt = NOW(3) WHERE id = ?",
        [amount, targetBranchId]
      );
    }

    await db.query(
      `UPDATE WalletTransaction
       SET branchId = ?, amount = ?, paymentMode = ?, referenceNo = ?, note = ?
       WHERE id = ?`,
      [targetBranchId, amount, paymentMode, referenceNo, note, id]
    );

    revalidatePath("/wallet");
    revalidatePath("/dashboard");
    revalidatePath("/branches");
    revalidatePath("/reports");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating wallet entry:", error);
    return { success: false, error: error.message || "Failed to update wallet entry" };
  }
}

export async function deleteWalletEntry(id: string) {
  try {
    const session = await auth();
    if (!session?.user || (session.user as any)?.role !== "SUPER_ADMIN") {
      return { success: false, error: "Unauthorized: Only Super Admin can delete wallet entries." };
    }

    const [rows] = await db.query("SELECT * FROM WalletTransaction WHERE id = ?", [id]);
    const existing = (rows as any[])[0];
    if (!existing) {
      return { success: false, error: "Wallet entry not found." };
    }
    if (existing.type !== "CREDIT") {
      return { success: false, error: "Purchase payout entries cannot be deleted directly." };
    }

    await db.query(
      "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) - ?, updatedAt = NOW(3) WHERE id = ?",
      [Number(existing.amount || 0), existing.branchId]
    );
    await db.query("DELETE FROM WalletTransaction WHERE id = ?", [id]);

    revalidatePath("/wallet");
    revalidatePath("/dashboard");
    revalidatePath("/branches");
    revalidatePath("/reports");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting wallet entry:", error);
    return { success: false, error: error.message || "Failed to delete wallet entry" };
  }
}
