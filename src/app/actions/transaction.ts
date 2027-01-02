"use server";

import db from "@/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";

export async function searchCustomer(query: string) {
  try {
    const [customers] = await db.query(
      "SELECT * FROM Customer WHERE aadhaarNumber = ? OR mobile = ?", 
      [query, query]
    );
    if ((customers as any[]).length === 0) return { success: false, message: "No customer found with this number." };
    
    const customer = (customers as any[])[0];
    if (customer.isFraud) {
      return { 
        success: false, 
        message: "This customer is flagged for fraudulent activity and cannot proceed with any transactions.",
        reason: customer.fraudReason,
        isFraud: true
      };
    }
    
    return { success: true, data: customer };
  } catch (error) {
    console.error("Error searching customer:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function getDraftTransaction(aadhaar: string, isNewMode: boolean = false, txnId?: string) {
  try {
    const [customers] = await db.query(
      "SELECT c.*, b.name as branchName, b.googleReviewUrl FROM Customer c LEFT JOIN Branch b ON c.branchId = b.id WHERE c.aadhaarNumber = ?",
      [aadhaar]
    );
    if ((customers as any[]).length === 0) return { success: false, message: "Customer not found" };
    
    const customer = (customers as any[])[0];
    
    let transactions: any[] = [];
    if (txnId) {
      const [txns] = await db.query(
        "SELECT t.*, b.name as branchName, b.googleReviewUrl FROM `Transaction` t LEFT JOIN Branch b ON t.branchId = b.id WHERE t.id = ?",
        [txnId]
      );
      transactions = txns as any[];
    } else if (!isNewMode) {
      const [txns] = await db.query(
        "SELECT t.*, b.name as branchName, b.googleReviewUrl FROM `Transaction` t LEFT JOIN Branch b ON t.branchId = b.id WHERE t.customerId = ? AND t.status = 'PENDING' ORDER BY t.createdAt DESC LIMIT 1",
        [customer.id]
      );
      transactions = txns as any[];
    }
    
    let draftData: any = {
      customerId: customer.id,
      aadhaarNumber: customer.aadhaarNumber,
      fullName: customer.fullName,
      dob: customer.dob ? new Date(customer.dob).toISOString().split('T')[0] : "",
      gender: customer.gender,
      mobile: customer.mobile,
      address: customer.address,
      currentAddress: customer.currentAddress,
      refName: customer.refName || "",
      refMobile: customer.refMobile || "",
      refRelation: customer.refRelation || "",
      transactionId: null,
      goldItems: [],
      photo: null,
      goldPhoto: null,
      invoicePhoto: null,
      signature: null,
      branchId: customer.branchId,
      branchName: customer.branchName || "Main Branch",
      googleReviewUrl: customer.googleReviewUrl || null,
    };

    // Get documents (Customer Photo usually saved even without transaction)
    const [docs] = await db.query("SELECT documentType, fileUrl FROM CustomerDocument WHERE customerId = ?", [customer.id]);
    draftData.goldPhotos = [];
    draftData.invoicePhotos = [];
    for (const doc of (docs as any[])) {
      if (doc.documentType === "CUSTOMER_PHOTO") draftData.photo = doc.fileUrl;
      // If it's a new transaction, ignore previous gold/invoice photos
      if (!isNewMode) {
        if (doc.documentType === "GOLD_IMAGE") {
          draftData.goldPhoto = doc.fileUrl;
          draftData.goldPhotos.push(doc.fileUrl);
        }
        if (doc.documentType === "INVOICE") {
          draftData.invoicePhoto = doc.fileUrl;
          draftData.invoicePhotos.push(doc.fileUrl);
        }
        if (doc.documentType === "SIGNATURE") draftData.signature = doc.fileUrl;
      }
    }

    if (!isNewMode && transactions.length > 0) {
      const txn = (transactions as any[])[0];
      draftData.transactionId = txn.id;
      draftData.transactionNumber = txn.transactionNumber;
      draftData.totalPayout = txn.finalAmount;
      draftData.status = txn.status;
      draftData.paymentMethod = txn.paymentMethod || "CASH";
      draftData.lessPercent = txn.lessPercent || 0;
      draftData.addAmount = txn.addAmount || 0;
      draftData.branchId = txn.branchId;
      draftData.branchName = txn.branchName || "Main Branch";
      draftData.googleReviewUrl = txn.googleReviewUrl || draftData.googleReviewUrl;
      
      const [items] = await db.query("SELECT * FROM GoldItem WHERE transactionId = ?", [txn.id]);
      draftData.goldItems = (items as any[]).map((item: any) => ({
        id: item.id,
        metal: item.goldType || "GOLD",
        type: item.ornamentName,
        gross: item.grossWeight.toString(),
        stone: item.stoneWeight.toString(),
        purity: item.purity.toString(),
        rate: item.ratePerGram.toString(),
        less: "0",
        add: "0"
      }));
    }

    return { success: true, data: draftData };
  } catch (error) {
    console.error("Error fetching draft:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function resolveBranchId(branchId: string | null | undefined): Promise<string> {
  if (!branchId || branchId === "DEFAULT_BRANCH") {
    const [branches] = await db.query("SELECT id FROM Branch WHERE status = 'ACTIVE' LIMIT 1");
    if ((branches as any[]).length > 0) {
      return (branches as any[])[0].id;
    }
  } else {
    const [branches] = await db.query("SELECT id FROM Branch WHERE id = ?", [branchId]);
    if ((branches as any[]).length > 0) {
      return branchId;
    }
    const [fallbackBranches] = await db.query("SELECT id FROM Branch WHERE status = 'ACTIVE' LIMIT 1");
    if ((fallbackBranches as any[]).length > 0) {
      return (fallbackBranches as any[])[0].id;
    }
  }
  return "DEFAULT_BRANCH";
}

export async function saveCustomer(data: any) {
  try {
    const { aadhaarNumber, fullName, dob, gender, mobile, address, currentAddress, refName, refMobile, refRelation } = data;
    
    const cleanedName = String(fullName || "").trim();
    if (!cleanedName || cleanedName === "N/A") {
      return { success: false, error: "Valid customer full name is required." };
    }
    const cleanedAddress = String(address || "").trim();
    if (!cleanedAddress || cleanedAddress === "N/A") {
      return { success: false, error: "Valid customer permanent address is required." };
    }

    // Server-side session verification to enforce user's branch
    const session = await auth();
    const userRole = (session?.user as any)?.role;
    let targetBranchId = data.branchId;
    if (userRole !== "SUPER_ADMIN" && session?.user) {
      targetBranchId = (session.user as any).branchId;
    }
    const branchId = await resolveBranchId(targetBranchId);
    const createdBy = session?.user?.id || data.createdBy || "SYSTEM";

    // Find or Create Customer
    const [existingCustomers] = await db.query(
      "SELECT id, aadhaarNumber, mobile FROM Customer WHERE aadhaarNumber = ? OR mobile = ?",
      [aadhaarNumber, mobile]
    );

    let customerId;
    
    if ((existingCustomers as any[]).length > 0) {
      if ((existingCustomers as any[]).length > 1) {
        return { success: false, error: "The provided Aadhaar number and Mobile number belong to different existing customers. Please verify the details." };
      }

      const existing = (existingCustomers as any[])[0];

      if (existing.aadhaarNumber !== aadhaarNumber) {
        return { success: false, error: "This mobile number is already registered with a different Aadhaar number." };
      }
      
      customerId = existing.id;
      // Update existing customer info
      await db.query(
        "UPDATE Customer SET fullName = ?, dob = ?, gender = ?, mobile = ?, address = ?, currentAddress = ?, refName = ?, refMobile = ?, refRelation = ?, branchId = ?, updatedAt = NOW(3) WHERE id = ?",
        [cleanedName, dob ? new Date(dob) : null, gender, mobile, cleanedAddress, currentAddress, refName || null, refMobile || null, refRelation || null, branchId, customerId]
      );
    } else {
      customerId = crypto.randomUUID();
      const customerCode = `CUST-${Math.floor(100000 + Math.random() * 900000)}`;
      await db.query(
        "INSERT INTO Customer (id, customerCode, aadhaarNumber, aadhaarVerified, fullName, dob, gender, mobile, address, currentAddress, refName, refMobile, refRelation, createdBy, branchId, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(3))",
        [customerId, customerCode, aadhaarNumber, true, cleanedName, dob ? new Date(dob) : null, gender, mobile, cleanedAddress, currentAddress, refName || null, refMobile || null, refRelation || null, createdBy, branchId]
      );
    }

    return { success: true, customerId };
  } catch (error) {
    console.error("Error saving customer:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function updateCustomerDetails(customerId: string, data: {
  fullName: string;
  address: string;
  currentAddress?: string;
  mobile?: string;
  email?: string;
  panNumber?: string;
}) {
  try {
    const session = await auth();
    if (!session?.user) {
      return { success: false, error: "Unauthorized" };
    }

    const cleanedName = String(data.fullName || "").trim();
    if (!cleanedName || cleanedName === "N/A") {
      return { success: false, error: "Valid customer full name is required." };
    }

    const cleanedAddress = String(data.address || "").trim();
    if (!cleanedAddress || cleanedAddress === "N/A") {
      return { success: false, error: "Valid customer permanent address is required." };
    }

    await db.query(
      "UPDATE Customer SET fullName = ?, address = ?, currentAddress = ?, mobile = COALESCE(?, mobile), email = ?, panNumber = ?, updatedAt = NOW(3) WHERE id = ?",
      [
        cleanedName,
        cleanedAddress,
        data.currentAddress || null,
        data.mobile || null,
        data.email || null,
        data.panNumber || null,
        customerId
      ]
    );

    revalidatePath("/customers");
    revalidatePath("/transactions");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating customer details:", error);
    return { success: false, error: error.message || "Failed to update customer details." };
  }
}

export async function saveTransactionDraft(data: any) {
  try {
    const { customerId, transactionId: existingTxnId } = data;
    
    // Server-side session verification to enforce user's branch
    const session = await auth();
    const userRole = (session?.user as any)?.role;
    let targetBranchId = data.branchId;
    if (userRole !== "SUPER_ADMIN" && session?.user) {
      targetBranchId = (session.user as any).branchId;
    }
    const branchId = await resolveBranchId(targetBranchId);
    const createdBy = session?.user?.id || data.createdBy || "SYSTEM";
    
    let transactionId = existingTxnId;
    let transactionNumber;

    if (transactionId) {
      // Update existing draft with current branch and creator
      const [branches] = await db.query("SELECT name FROM Branch WHERE id = ?", [branchId]);
      const branchName = (branches as any[]).length > 0 ? (branches as any[])[0].name : "Main Branch";
      const cleanBranch = branchName.replace(/\s+/g, "").replace(/branch/gi, "");

      const [rows] = await db.query("SELECT transactionNumber FROM `Transaction` WHERE id = ?", [transactionId]);
      if ((rows as any[]).length > 0) {
        const oldNumber = (rows as any[])[0].transactionNumber;
        // Keep the original sequential number but update the branch name prefix if format matches
        const parts = oldNumber.split("/");
        if (parts.length >= 4) {
          parts[1] = cleanBranch;
          transactionNumber = parts.join("/");
        } else {
          transactionNumber = oldNumber;
        }

        await db.query(
          "UPDATE `Transaction` SET branchId = ?, createdBy = ?, transactionNumber = ?, updatedAt = NOW(3) WHERE id = ?",
          [branchId, createdBy, transactionNumber, transactionId]
        );
      }
    } else {
      transactionId = crypto.randomUUID();
      // Fetch branch name
      const [branches] = await db.query("SELECT name FROM Branch WHERE id = ?", [branchId]);
      const branchName = (branches as any[]).length > 0 ? (branches as any[])[0].name : "Main Branch";
      const cleanBranch = branchName.replace(/\s+/g, "").replace(/branch/gi, "");
      const currentYear = new Date().getFullYear();
      transactionNumber = `GPC/${cleanBranch}/${currentYear}/${Math.floor(100000 + Math.random() * 900000)}`;
      await db.query(
        "INSERT INTO `Transaction` (id, transactionNumber, customerId, branchId, createdBy, status, updatedAt) VALUES (?, ?, ?, ?, ?, ?, NOW(3))",
        [transactionId, transactionNumber, customerId, branchId, createdBy, "PENDING"]
      );
    }

    // Fetch branch name and review link to return
    const [branches] = await db.query("SELECT name, googleReviewUrl FROM Branch WHERE id = ?", [branchId]);
    const branchName = (branches as any[]).length > 0 ? (branches as any[])[0].name : "Main Branch";
    const googleReviewUrl = (branches as any[]).length > 0 ? (branches as any[])[0].googleReviewUrl : null;

    return { success: true, transactionId, transactionNumber, branchId, branchName, googleReviewUrl };
  } catch (error) {
    console.error("Error saving transaction draft:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function saveTransactionPhotos(transactionId: string, customerId: string, photos: { customerPhoto?: string, goldPhoto?: string, invoicePhoto?: string, goldPhotos?: string[], invoicePhotos?: string[] }) {
  try {
    if (photos.customerPhoto) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "CUSTOMER_PHOTO"]);
      await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "CUSTOMER_PHOTO", photos.customerPhoto]);
      await db.query("UPDATE Customer SET photoUrl = ? WHERE id = ?", [photos.customerPhoto, customerId]);
    }
    if (photos.goldPhotos) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "GOLD_IMAGE"]);
      for (const photo of photos.goldPhotos) {
        if (photo) {
          await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "GOLD_IMAGE", photo]);
        }
      }
    } else if (photos.goldPhoto) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "GOLD_IMAGE"]);
      await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "GOLD_IMAGE", photos.goldPhoto]);
    }
    
    if (photos.invoicePhotos) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "INVOICE"]);
      for (const photo of photos.invoicePhotos) {
        if (photo) {
          await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "INVOICE", photo]);
        }
      }
    } else if (photos.invoicePhoto) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "INVOICE"]);
      await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "INVOICE", photos.invoicePhoto]);
    }
    return { success: true };
  } catch (error) {
    console.error("Error saving photos:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function saveTransactionValuation(
  transactionId: string, 
  goldItems: any[], 
  totalPayout: number = 0, 
  paymentMethod: string = "CASH", 
  lessPercent: number = 0, 
  addAmount: number = 0
) {
  try {
    const cleanLessPercent = isNaN(Number(lessPercent)) ? 0 : Number(lessPercent);
    const cleanAddAmount = isNaN(Number(addAmount)) ? 0 : Number(addAmount);
    const cleanTotalPayout = isNaN(Number(totalPayout)) ? 0 : Number(totalPayout);

    // Calculate summaries safely
    const totalWeight = goldItems.reduce((sum: number, item: any) => {
      const g = parseFloat(item.gross);
      return sum + (isNaN(g) ? 0 : g);
    }, 0);

    const validPurities = goldItems
      .map((item: any) => parseFloat(item.purity))
      .filter((p: number) => !isNaN(p) && p > 0);

    const avgPurity = validPurities.length > 0 
      ? validPurities.reduce((sum: number, p: number) => sum + p, 0) / validPurities.length 
      : 0;

    await db.query(
      "UPDATE `Transaction` SET totalWeight = ?, purity = ?, finalAmount = ?, paymentMethod = ?, lessPercent = ?, addAmount = ?, updatedAt = NOW(3) WHERE id = ?",
      [
        isNaN(totalWeight) ? 0 : Number(totalWeight.toFixed(3)),
        isNaN(avgPurity) ? 0 : Number(avgPurity.toFixed(2)),
        cleanTotalPayout,
        paymentMethod || "CASH",
        cleanLessPercent,
        cleanAddAmount,
        transactionId
      ]
    );

    // Delete old items if any (re-saving draft)
    await db.query("DELETE FROM GoldItem WHERE transactionId = ?", [transactionId]);

    // Insert new items with guaranteed non-NaN values
    for (const item of goldItems) {
      const gross = isNaN(parseFloat(item.gross)) ? 0 : parseFloat(item.gross);
      const stone = isNaN(parseFloat(item.stone)) ? 0 : parseFloat(item.stone);
      const netWeight = Math.max(0, gross - stone);
      const purity = isNaN(parseFloat(item.purity)) ? 0 : parseFloat(item.purity);
      const rate = isNaN(parseFloat(item.rate)) ? 0 : parseFloat(item.rate);
      const baseValue = netWeight * rate * (purity / 100);
      const finalValue = isNaN(baseValue) ? 0 : Number(baseValue.toFixed(2));

      await db.query(
        "INSERT INTO GoldItem (id, transactionId, goldType, ornamentName, grossWeight, stoneWeight, netWeight, purity, ratePerGram, lessPercent, addAmount, finalValue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          crypto.randomUUID(), 
          transactionId, 
          item.metal || "GOLD", 
          item.type || "Ornament", 
          gross, 
          stone, 
          Number(netWeight.toFixed(3)), 
          purity, 
          rate, 
          0, 
          0, 
          finalValue
        ]
      );
    }
    return { success: true };
  } catch (error) {
    console.error("Error saving valuation:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function saveTransactionSignature(transactionId: string, customerId: string, signature: string) {
  try {
    if (signature) {
      await db.query("DELETE FROM CustomerDocument WHERE customerId = ? AND documentType = ?", [customerId, "SIGNATURE"]);
      await db.query("INSERT INTO CustomerDocument (id, customerId, documentType, fileUrl) VALUES (?, ?, ?, ?)", [crypto.randomUUID(), customerId, "SIGNATURE", signature]);
    }
    return { success: true };
  } catch (error) {
    console.error("Error saving signature:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function completeTransaction(transactionId: string) {
  try {
    const [txRows] = await db.query(
      "SELECT id, status, finalAmount, branchId, paymentMethod, transactionNumber, createdBy FROM `Transaction` WHERE id = ?",
      [transactionId]
    );
    const txn = (txRows as any[])[0];

    await db.query("UPDATE `Transaction` SET status = 'COMPLETED', updatedAt = NOW(3) WHERE id = ?", [transactionId]);

    // Deduct purchase payout from branch shop wallet (only on transition into COMPLETED)
    if (txn && txn.status !== "COMPLETED" && Number(txn.finalAmount) > 0 && txn.branchId) {
      const amount = Number(txn.finalAmount);
      await db.query(
        "UPDATE Branch SET walletBalance = COALESCE(walletBalance, 0) - ?, updatedAt = NOW(3) WHERE id = ?",
        [amount, txn.branchId]
      );
      await db.query(
        `INSERT INTO WalletTransaction (id, branchId, type, amount, paymentMode, note, transactionId, createdBy)
         VALUES (?, ?, 'DEBIT', ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          txn.branchId,
          amount,
          txn.paymentMethod || "CASH",
          `Purchase Payout (${txn.transactionNumber})`,
          txn.id,
          txn.createdBy || "SYSTEM",
        ]
      );
    }

    revalidatePath("/wallet");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error) {
    console.error("Error completing transaction:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function markAsFraud(customerId: string, reason: string) {
  try {
    await db.query(
      "UPDATE Customer SET isFraud = 1, fraudReason = ?, updatedAt = NOW(3) WHERE id = ?",
      [reason, customerId]
    );
    return { success: true };
  } catch (error) {
    console.error("Error marking as fraud:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function getPublicTransaction(txnId: string) {
  try {
    const [txns] = await db.query(
      "SELECT t.*, b.name as branchName, b.googleReviewUrl FROM `Transaction` t LEFT JOIN Branch b ON t.branchId = b.id WHERE t.id = ?",
      [txnId]
    );
    if ((txns as any[]).length === 0) return { success: false, message: "Transaction not found" };
    const txn = (txns as any[])[0];

    const [customers] = await db.query("SELECT * FROM Customer WHERE id = ?", [txn.customerId]);
    if ((customers as any[]).length === 0) return { success: false, message: "Customer not found" };
    const customer = (customers as any[])[0];

    let draftData: any = {
      customerId: customer.id,
      aadhaarNumber: customer.aadhaarNumber,
      fullName: customer.fullName,
      dob: customer.dob ? new Date(customer.dob).toISOString().split('T')[0] : "",
      gender: customer.gender,
      mobile: customer.mobile,
      address: customer.address,
      currentAddress: customer.currentAddress,
      refName: customer.refName || "",
      refMobile: customer.refMobile || "",
      refRelation: customer.refRelation || "",
      transactionId: txn.id,
      transactionNumber: txn.transactionNumber,
      totalPayout: txn.finalAmount,
      status: txn.status,
      paymentMethod: txn.paymentMethod || "CASH",
      lessPercent: txn.lessPercent || 0,
      addAmount: txn.addAmount || 0,
      branchName: txn.branchName || "Main Branch",
      googleReviewUrl: txn.googleReviewUrl || null,
      goldItems: [],
      photo: null,
      goldPhoto: null,
      invoicePhoto: null,
      signature: null,
      goldPhotos: [],
      invoicePhotos: [],
    };

    // Get documents
    const [docs] = await db.query("SELECT documentType, fileUrl FROM CustomerDocument WHERE customerId = ?", [customer.id]);
    for (const doc of (docs as any[])) {
      if (doc.documentType === "CUSTOMER_PHOTO") draftData.photo = doc.fileUrl;
      if (doc.documentType === "GOLD_IMAGE") {
        draftData.goldPhoto = doc.fileUrl;
        draftData.goldPhotos.push(doc.fileUrl);
      }
      if (doc.documentType === "INVOICE") {
        draftData.invoicePhoto = doc.fileUrl;
        draftData.invoicePhotos.push(doc.fileUrl);
      }
      if (doc.documentType === "SIGNATURE") draftData.signature = doc.fileUrl;
    }

    const [items] = await db.query("SELECT * FROM GoldItem WHERE transactionId = ?", [txn.id]);
    draftData.goldItems = (items as any[]).map((item: any) => ({
      id: item.id,
      metal: item.goldType || "GOLD",
      type: item.ornamentName,
      gross: item.grossWeight.toString(),
      stone: item.stoneWeight.toString(),
      purity: item.purity.toString(),
      rate: item.ratePerGram.toString(),
      less: "0",
      add: "0"
    }));

    return { success: true, data: draftData };
  } catch (error) {
    console.error("Error fetching public transaction:", error);
    return { success: false, error: (error as any).message };
  }
}

export async function getCustomerTransactionHistory(customerId: string, aadhaarNumber?: string) {
  try {
    const cleanAadhaar = aadhaarNumber && aadhaarNumber.trim() !== "" ? aadhaarNumber.trim() : null;
    const whereClause = cleanAadhaar
      ? "(t.customerId = ? OR c.aadhaarNumber = ?)"
      : "t.customerId = ?";
    const params = cleanAadhaar ? [customerId, cleanAadhaar] : [customerId];

    const [rows] = await db.query(
      `SELECT
        t.id,
        t.transactionNumber,
        t.status,
        t.finalAmount,
        t.totalWeight,
        t.paymentMethod,
        t.createdAt,
        t.branchId,
        COALESCE(b.name, 'Unknown Branch') as branchName,
        (
          SELECT COALESCE(SUM(gi.grossWeight), 0)
          FROM GoldItem gi
          WHERE gi.transactionId = t.id AND gi.goldType = 'GOLD'
        ) as goldWeight,
        (
          SELECT COALESCE(SUM(gi.grossWeight), 0)
          FROM GoldItem gi
          WHERE gi.transactionId = t.id AND gi.goldType = 'SILVER'
        ) as silverWeight
      FROM \`Transaction\` t
      JOIN Customer c ON t.customerId = c.id
      LEFT JOIN Branch b ON t.branchId = b.id
      WHERE ${whereClause}
      ORDER BY t.createdAt DESC`,
      params
    );

    return { success: true, transactions: rows as any[] };
  } catch (error: any) {
    console.error("Error fetching customer transaction history:", error);
    return { success: false, transactions: [], error: error.message };
  }
}

