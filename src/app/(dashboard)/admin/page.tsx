import { Suspense } from "react";
import { AdminWorkspace } from "@/components/admin/admin-workspace";

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminWorkspace />
    </Suspense>
  );
}
