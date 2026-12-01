import { useEffect } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../context/AuthContext";
import { resolveAccount } from "../lib/navigation";
import DoctorAnalytics from "../components/DoctorAnalytics";

export default function DoctorAnalyticsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const account = resolveAccount(user);
  const allowed = account?.kind === "doctor" && /^Doctor [123]$/.test(account.assignment);
  useEffect(() => {
    if (!loading && !allowed) router.replace(account?.homeHref || "/login");
  }, [loading, allowed, account?.homeHref, router]);
  if (loading || !allowed) return <div role="status" className="flex items-center justify-center min-h-screen">Loading…</div>;
  return <DoctorAnalytics key={`${account.id}:${account.assignment}`} account={account} />;
}
