import { auth } from "@/auth";
import { getWalletData } from "@/lib/data";
import WalletClient from "@/components/dashboard/WalletClient";

export default async function WalletPage() {
  const session = await auth();
  const userRole = (session?.user as any)?.role;
  const userBranchId = (session?.user as any)?.branchId;
  const filterBranchId = userRole === "SUPER_ADMIN" ? undefined : userBranchId;

  const { branches, ledger } = await getWalletData(filterBranchId);

  return (
    <WalletClient
      initialBranches={branches}
      initialLedger={ledger}
      userRole={userRole}
      userBranchId={userBranchId}
    />
  );
}
