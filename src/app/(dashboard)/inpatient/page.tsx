import { Suspense } from "react";
import { BedBoard } from "@/components/inpatient/bed-board";
import { WorkspacePageSkeleton } from "@/components/shared/state-blocks";

export default function InpatientPage() {
  return (
    <Suspense fallback={<WorkspacePageSkeleton />}>
      <BedBoard />
    </Suspense>
  );
}
