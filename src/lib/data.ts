import db from "./db";

export async function getDashboardStats(branchId?: string) {
  try {
    const customerWhere = branchId ? "WHERE branchId = ?" : "";
    const transactionWhere = branchId ? "AND branchId = ?" : "";
    const metalBranchWhere = branchId ? "AND t.branchId = ?" : "";
    const params = branchId ? [branchId] : [];

    const calcGrowth = (current: number, prev: number) =>
      prev === 0 ? (current > 0 ? 100 : 0) : ((current - prev) / prev) * 100;

    // Run all stats queries in parallel (combining current + 24h-ago per table)
    const [
      [customerRows],
      [txRows],
      [metalRows],
    ]: any = await Promise.all([
      db.query(
        `SELECT
          COUNT(*) as totalCustomers,
          SUM(CASE WHEN createdAt < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) as prevCustomers
        FROM Customer ${customerWhere}`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(SUM(totalWeight), 0) as totalWeight,
          COALESCE(SUM(CASE WHEN createdAt < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN totalWeight ELSE 0 END), 0) as prevWeight,
          COALESCE(SUM(finalAmount), 0) as totalPayout,
          COALESCE(SUM(CASE WHEN createdAt < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN finalAmount ELSE 0 END), 0) as prevPayout
        FROM Transaction
        WHERE status = 'COMPLETED' ${transactionWhere}`,
        params
      ),
      db.query(
        `SELECT
          COALESCE(SUM(CASE WHEN gi.goldType = 'GOLD' THEN gi.grossWeight ELSE 0 END), 0) as goldWeight,
          COALESCE(SUM(CASE WHEN gi.goldType = 'GOLD' AND t.createdAt < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN gi.grossWeight ELSE 0 END), 0) as prevGoldWeight,
          COALESCE(SUM(CASE WHEN gi.goldType = 'SILVER' THEN gi.grossWeight ELSE 0 END), 0) as silverWeight,
          COALESCE(SUM(CASE WHEN gi.goldType = 'SILVER' AND t.createdAt < DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN gi.grossWeight ELSE 0 END), 0) as prevSilverWeight,
          COALESCE(SUM(CASE WHEN gi.goldType = 'GOLD' THEN gi.finalValue * (1 - LEAST(3, GREATEST(0, COALESCE(t.lessPercent, 0))) / 100) ELSE 0 END), 0) as goldAmount,
          COALESCE(SUM(CASE WHEN gi.goldType = 'SILVER' THEN gi.finalValue * (1 - LEAST(3, GREATEST(0, COALESCE(t.lessPercent, 0))) / 100) ELSE 0 END), 0) as silverAmount
        FROM GoldItem gi
        JOIN Transaction t ON gi.transactionId = t.id
        WHERE t.status = 'COMPLETED' ${metalBranchWhere}`,
        params
      ),
    ]);

    const totalCustomers = Number(customerRows[0]?.totalCustomers || 0);
    const prevCustomers = Number(customerRows[0]?.prevCustomers || 0);
    const customerGrowth = calcGrowth(totalCustomers, prevCustomers);

    const totalWeight = Number(txRows[0]?.totalWeight || 0);
    const prevWeight = Number(txRows[0]?.prevWeight || 0);
    const weightGrowth = calcGrowth(totalWeight, prevWeight);

    const totalPayout = Number(txRows[0]?.totalPayout || 0);
    const prevPayout = Number(txRows[0]?.prevPayout || 0);
    const payoutGrowth = calcGrowth(totalPayout, prevPayout);

    const goldWeight = Number(metalRows[0]?.goldWeight || 0);
    const prevGoldWeight = Number(metalRows[0]?.prevGoldWeight || 0);
    const goldWeightGrowth = calcGrowth(goldWeight, prevGoldWeight);

    const silverWeight = Number(metalRows[0]?.silverWeight || 0);
    const prevSilverWeight = Number(metalRows[0]?.prevSilverWeight || 0);
    const silverWeightGrowth = calcGrowth(silverWeight, prevSilverWeight);

    const formatINR = (val: number) =>
      val.toLocaleString('en-IN', {
        maximumFractionDigits: 0,
        style: 'currency',
        currency: 'INR',
      });

    const rawGoldAmount = Number(metalRows[0]?.goldAmount || 0);
    const rawSilverAmount = Number(metalRows[0]?.silverAmount || 0);
    const rawOtherAmount = totalPayout - (rawGoldAmount + rawSilverAmount);

    const goldAmount = formatINR(rawGoldAmount);
    const silverAmount = formatINR(rawSilverAmount);
    const otherAmount = formatINR(rawOtherAmount);

    return {
      totalCustomers: totalCustomers || 0,
      customerGrowth: customerGrowth.toFixed(1),
      totalWeight: (totalWeight || 0).toFixed(2),
      weightGrowth: weightGrowth.toFixed(1),
      goldWeight: goldWeight.toFixed(2),
      goldWeightGrowth: goldWeightGrowth.toFixed(1),
      goldAmount,
      silverWeight: silverWeight.toFixed(2),
      silverWeightGrowth: silverWeightGrowth.toFixed(1),
      silverAmount,
      otherAmount,
      totalPayout: formatINR(totalPayout || 0),
      payoutGrowth: payoutGrowth.toFixed(1),
    };
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return {
      totalCustomers: 0,
      customerGrowth: "0",
      totalWeight: "0.00",
      weightGrowth: "0",
      goldWeight: "0.00",
      goldWeightGrowth: "0",
      goldAmount: "₹0",
      silverWeight: "0.00",
      silverWeightGrowth: "0",
      silverAmount: "₹0",
      otherAmount: "₹0",
      totalPayout: "₹0",
      payoutGrowth: "0",
    };
  }
}

export async function getRecentTransactions(branchId?: string) {
  try {
    const whereClause = branchId ? "WHERE c.branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT 
        t.*, 
        c.fullName as customerName, 
        c.customerCode,
        c.aadhaarNumber,
        c.mobile,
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
      FROM Transaction t
      JOIN Customer c ON t.customerId = c.id
      ${whereClause}
      ORDER BY t.createdAt DESC
      LIMIT 5
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching recent transactions:", error);
    return [];
  }
}

export async function getCustomers(branchId?: string) {
  try {
    const selectCols = `
      c.id, c.customerCode, c.aadhaarNumber, c.aadhaarVerified, c.fullName,
      c.dob, c.gender, c.mobile, c.alternateMobile, c.email, c.panNumber,
      c.address, c.currentAddress, c.refName, c.refMobile, c.refRelation,
      c.occupation, c.createdBy, c.branchId, c.createdAt, c.updatedAt,
      c.isFraud, c.fraudReason,
      COALESCE(SUM(t.finalAmount), 0) as totalAmount,
      COUNT(t.id) as transactionCount,
      GROUP_CONCAT(DISTINCT t.paymentMethod SEPARATOR ', ') as paymentMethods
    `;
    const query = branchId
      ? `
        SELECT ${selectCols}
        FROM Customer c
        LEFT JOIN \`Transaction\` t ON c.id = t.customerId AND t.status = 'COMPLETED'
        WHERE c.branchId = ?
        GROUP BY c.id
        ORDER BY c.createdAt DESC
      `
      : `
        SELECT ${selectCols}
        FROM Customer c
        LEFT JOIN \`Transaction\` t ON c.id = t.customerId AND t.status = 'COMPLETED'
        GROUP BY c.id
        ORDER BY c.createdAt DESC
      `;

    const [[rows], [allTxCounts]] = await Promise.all([
      db.query(query, branchId ? [branchId] : []),
      db.query(`
        SELECT t.customerId, c.aadhaarNumber, COUNT(t.id) as cnt
        FROM \`Transaction\` t
        JOIN Customer c ON t.customerId = c.id
        WHERE t.status = 'COMPLETED'
        GROUP BY t.customerId, c.aadhaarNumber
      `),
    ]);
    const customers = rows as any[];

    const countByAadhaar = new Map<string, number>();
    const countByCustomerId = new Map<string, number>();
    for (const row of allTxCounts as any[]) {
      const cnt = Number(row.cnt || 0);
      countByCustomerId.set(row.customerId, (countByCustomerId.get(row.customerId) || 0) + cnt);
      if (row.aadhaarNumber && String(row.aadhaarNumber).trim() !== "") {
        const key = String(row.aadhaarNumber).trim();
        countByAadhaar.set(key, (countByAadhaar.get(key) || 0) + cnt);
      }
    }

    return customers.map((c) => {
      const aadhaarKey = c.aadhaarNumber ? String(c.aadhaarNumber).trim() : "";
      const allBranchCount = aadhaarKey
        ? (countByAadhaar.get(aadhaarKey) ?? Number(c.transactionCount || 0))
        : (countByCustomerId.get(c.id) ?? Number(c.transactionCount || 0));
      return {
        ...c,
        allBranchTransactionCount: allBranchCount,
      };
    });
  } catch (error) {
    console.error("Error fetching customers:", error);
    return [];
  }
}

export async function getUserById(id: string) {
  try {
    const [rows] = await db.query("SELECT * FROM User WHERE id = ?", [id]);
    return (rows as any[])[0] || null;
  } catch (error) {
    console.error("Error fetching user:", error);
    return null;
  }
}

export async function getBranchById(id: string) {
  try {
    const [rows] = await db.query("SELECT * FROM Branch WHERE id = ?", [id]);
    return (rows as any[])[0] || null;
  } catch (error) {
    console.error("Error fetching branch:", error);
    return null;
  }
}

export async function getBranches(branchId?: string) {
  try {
    const whereClause = branchId ? "WHERE id = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`SELECT * FROM Branch ${whereClause} ORDER BY name ASC`, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching branches:", error);
    return [];
  }
}

export async function getUsers(branchId?: string) {
  try {
    const whereClause = branchId ? "WHERE u.branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT u.*, b.name as branchName 
      FROM User u 
      LEFT JOIN Branch b ON u.branchId = b.id 
      ${whereClause}
      ORDER BY u.name ASC
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching users:", error);
    return [];
  }
}

export async function getAllTransactions(branchId?: string) {
  try {
    const whereClause = branchId ? "WHERE t.branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT 
        t.*, 
        COALESCE(c.fullName, 'Unknown Customer') as customerName, 
        c.customerCode,
        c.aadhaarNumber,
        c.mobile,
        b.googleReviewUrl,
        gi_agg.ornaments,
        gi_agg.purities,
        COALESCE(gi_agg.goldWeight, 0) as goldWeight,
        COALESCE(gi_agg.silverWeight, 0) as silverWeight,
        COALESCE(gi_agg.goldAmount, 0) * (1 - LEAST(3, GREATEST(0, COALESCE(t.lessPercent, 0))) / 100) as goldAmount,
        COALESCE(gi_agg.silverAmount, 0) * (1 - LEAST(3, GREATEST(0, COALESCE(t.lessPercent, 0))) / 100) as silverAmount
      FROM Transaction t
      LEFT JOIN Customer c ON t.customerId = c.id
      LEFT JOIN Branch b ON t.branchId = b.id
      LEFT JOIN (
        SELECT
          transactionId,
          GROUP_CONCAT(CONCAT(ornamentName, ' (', goldType, ')') SEPARATOR ', ') as ornaments,
          GROUP_CONCAT(CONCAT(purity, '%') SEPARATOR ', ') as purities,
          SUM(CASE WHEN goldType = 'GOLD' THEN grossWeight ELSE 0 END) as goldWeight,
          SUM(CASE WHEN goldType = 'SILVER' THEN grossWeight ELSE 0 END) as silverWeight,
          SUM(CASE WHEN goldType = 'GOLD' THEN finalValue ELSE 0 END) as goldAmount,
          SUM(CASE WHEN goldType = 'SILVER' THEN finalValue ELSE 0 END) as silverAmount
        FROM GoldItem
        GROUP BY transactionId
      ) gi_agg ON gi_agg.transactionId = t.id
      ${whereClause}
      ORDER BY t.createdAt DESC
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching all transactions:", error);
    return [];
  }
}
export async function getDailyRevenue(branchId?: string) {
  try {
    const whereClause = branchId ? "AND branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT 
        DATE_FORMAT(createdAt, '%d %b') as label,
        SUM(finalAmount) as amount
      FROM \`Transaction\`
      WHERE status = 'COMPLETED'
      ${whereClause}
      AND createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      GROUP BY DATE(createdAt), label
      ORDER BY DATE(createdAt) ASC
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching daily revenue:", error);
    return [];
  }
}

export async function getWeeklyRevenue(branchId?: string) {
  try {
    const whereClause = branchId ? "AND branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT 
        CONCAT('Week ', WEEK(createdAt)) as label,
        SUM(finalAmount) as amount
      FROM \`Transaction\`
      WHERE status = 'COMPLETED'
      ${whereClause}
      AND createdAt >= DATE_SUB(NOW(), INTERVAL 8 WEEK)
      GROUP BY WEEK(createdAt), label
      ORDER BY MIN(createdAt) ASC
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching weekly revenue:", error);
    return [];
  }
}

export async function getMonthlyRevenue(branchId?: string) {
  try {
    const whereClause = branchId ? "AND branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(`
      SELECT 
        DATE_FORMAT(createdAt, '%b') as label,
        SUM(finalAmount) as amount
      FROM \`Transaction\`
      WHERE status = 'COMPLETED'
      ${whereClause}
      AND createdAt >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
      GROUP BY DATE_FORMAT(createdAt, '%Y-%m'), label
      ORDER BY DATE_FORMAT(createdAt, '%Y-%m') ASC
    `, params);
    return rows as any[];
  } catch (error) {
    console.error("Error fetching monthly revenue:", error);
    return [];
  }
}

export async function getEnquiries(branchId?: string) {
  try {
    const whereClause = branchId ? "WHERE e.branchId = ?" : "";
    const params = branchId ? [branchId] : [];
    const [rows] = await db.query(
      `SELECT e.*, COALESCE(b.name, 'Main Branch') as branchName
       FROM Enquiry e
       LEFT JOIN Branch b ON e.branchId COLLATE utf8mb4_unicode_ci = b.id COLLATE utf8mb4_unicode_ci
       ${whereClause}
       ORDER BY e.createdAt DESC`,
      params
    );
    return rows as any[];
  } catch (error) {
    console.error("Error fetching enquiries:", error);
    return [];
  }
}

export async function getWalletData(branchId?: string) {
  try {
    const branchWhere = branchId ? "WHERE id = ?" : "";
    const ledgerWhere = branchId ? "WHERE wt.branchId = ?" : "";
    const params = branchId ? [branchId] : [];

    const [[branches], [ledger]] = await Promise.all([
      db.query(
        `SELECT id, name, code, COALESCE(walletBalance, 0) as walletBalance FROM Branch ${branchWhere} ORDER BY name ASC`,
        params
      ),
      db.query(
        `SELECT
          wt.*,
          COALESCE(b.name, 'Unknown Branch') as branchName,
          COALESCE(u.name, 'System') as createdByName,
          t.transactionNumber
        FROM WalletTransaction wt
        LEFT JOIN Branch b ON wt.branchId COLLATE utf8mb4_unicode_ci = b.id COLLATE utf8mb4_unicode_ci
        LEFT JOIN User u ON wt.createdBy COLLATE utf8mb4_unicode_ci = u.id COLLATE utf8mb4_unicode_ci
        LEFT JOIN \`Transaction\` t ON wt.transactionId COLLATE utf8mb4_unicode_ci = t.id COLLATE utf8mb4_unicode_ci
        ${ledgerWhere}
        ORDER BY wt.createdAt DESC`,
        params
      ),
    ]);

    return {
      branches: branches as any[],
      ledger: ledger as any[],
    };
  } catch (error) {
    console.error("Error fetching wallet data:", error);
    return { branches: [], ledger: [] };
  }
}
