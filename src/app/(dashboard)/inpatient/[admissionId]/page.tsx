import { InpatientChart } from "@/components/inpatient/inpatient-chart";

export default async function InpatientChartPage({
  params,
}: {
  params: Promise<{ admissionId: string }>;
}) {
  const { admissionId } = await params;
  return <InpatientChart admissionId={admissionId} />;
}
