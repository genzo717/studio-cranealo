import { NextResponse } from "next/server";
import {
  DEFAULT_CLIENT_DRIVE_ROOT_ID,
  getGoogleDriveFolderMeta,
  listGoogleDriveFolders,
} from "@/lib/google-drive";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const parentIdParam = searchParams.get("parentId");
  const parentId =
    parentIdParam === null
      ? DEFAULT_CLIENT_DRIVE_ROOT_ID
      : parentIdParam === "MY_DRIVE"
      ? "root"
      : parentIdParam;

  const [folders, currentFolder] = await Promise.all([
    listGoogleDriveFolders(q, q.trim() ? undefined : parentId),
    parentId && parentId !== "root"
      ? getGoogleDriveFolderMeta(parentId)
      : Promise.resolve({
          id: "root",
          name: "Mi Unidad",
          webViewLink: "https://drive.google.com/drive/my-drive",
        }),
  ]);

  if (folders === null) {
    return NextResponse.json(
      { connected: false, folders: [], defaultRootId: DEFAULT_CLIENT_DRIVE_ROOT_ID },
      { status: 200 }
    );
  }

  return NextResponse.json({
    connected: true,
    defaultRootId: DEFAULT_CLIENT_DRIVE_ROOT_ID,
    currentFolder,
    folders,
  });
}
