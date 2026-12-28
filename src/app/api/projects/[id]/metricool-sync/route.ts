import { NextResponse } from "next/server";
import { getOrSyncPreviousMonthMetricoolInsights } from "@/lib/metricool";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await getOrSyncPreviousMonthMetricoolInsights(id, false);
  return NextResponse.json(result);
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await getOrSyncPreviousMonthMetricoolInsights(id, true);
  return NextResponse.json(result);
}
