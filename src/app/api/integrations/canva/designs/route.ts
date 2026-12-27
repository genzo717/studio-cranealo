import { NextResponse } from "next/server";
import { listCanvaDesigns } from "@/lib/canva";
import { CanvaConfig, getIntegrationConfig } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";
  const { enabled, config } = await getIntegrationConfig<CanvaConfig>("CANVA");
  const connected = Boolean(enabled && config.accessToken);

  if (!connected) {
    return NextResponse.json({
      connected: false,
      designs: [],
      userName: "",
    });
  }

  const res = await listCanvaDesigns(q);
  return NextResponse.json({
    connected: true,
    userName: config.userName || "",
    designs: res.designs,
    error: res.error,
  });
}
