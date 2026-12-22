import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/server/admin";

/**
 * Admin area: a 404 for anyone else. A layout is not re-run on every
 * navigation, so each admin page and route checks requireAdmin() again.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await requireAdmin())) notFound();
  return children;
}
