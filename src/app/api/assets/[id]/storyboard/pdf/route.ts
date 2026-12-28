import { NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts, PDFName, PDFString } from "pdf-lib";
import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Sanitize text for WinAnsi (keeps all Spanish accents áéíóúüñ¿¡ intact, replaces unsupported symbols/emojis)
function safeText(input: string): string {
  return (input || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "")
    .trim();
}

function wrapText(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = safeText(text);
  if (!clean) return [];
  const paragraphs = clean.split(/\n+/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle single very long word (e.g. URL)
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function loadImageFileBytes(
  filePathCandidates: string[]
): Promise<{ bytes: Buffer; isPng: boolean } | null> {
  for (const fullPath of filePathCandidates) {
    try {
      const bytes = await readFile(fullPath);
      const isPng =
        bytes.length > 4 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47;
      const isJpg =
        bytes.length > 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff;
      if (isPng || isJpg) return { bytes, isPng };
    } catch {
      // try next
    }
  }
  return null;
}

async function loadSketchBytes(imageUrl?: string | null): Promise<{
  bytes: Buffer;
  isPng: boolean;
} | null> {
  if (!imageUrl) return null;
  try {
    // Support inline base64 data URLs (Vercel fallback when Blob token isn't configured)
    const dataMatch = imageUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (dataMatch) {
      const bytes = Buffer.from(dataMatch[2], "base64");
      const isPng =
        bytes.length > 4 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47;
      const isJpg =
        bytes.length > 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff;
      if (isPng || isJpg) return { bytes, isPng };
      return null;
    }

    // Support remote HTTPS URLs (e.g. Vercel Blob in production!)
    if (/^https?:\/\//i.test(imageUrl)) {
      const res = await fetch(imageUrl);
      if (!res.ok) return null;
      const bytes = Buffer.from(await res.arrayBuffer());
      const isPng =
        bytes.length > 4 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47;
      const isJpg =
        bytes.length > 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff;
      if (isPng || isJpg) return { bytes, isPng };
      return null;
    }

    const clean = imageUrl.split("?")[0];
    const filename = path.basename(clean);
    if (!filename || filename.includes("..")) return null;

    return loadImageFileBytes([
      path.join(process.cwd(), "public", "storyboards", filename),
      path.join(process.cwd(), "public", "uploads", filename),
      path.join(process.cwd(), "public", filename),
    ]);
  } catch {
    return null;
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const asset = await prisma.asset.findUnique({
      where: { id },
      include: {
        project: true,
        storyboardFrames: { orderBy: { orderIndex: "asc" } },
      },
    });

    if (!asset) {
      return NextResponse.json({ error: "Pieza no encontrada" }, { status: 404 });
    }

    const pdfDoc = await PDFDocument.create();
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

    // Cranealo Brandbook Colors
    const cPurple = rgb(76 / 255, 35 / 255, 113 / 255); // #4C2371
    const cViolet = rgb(126 / 255, 76 / 255, 165 / 255); // #7E4CA5
    const cObsidian = rgb(8 / 255, 14 / 255, 18 / 255); // #080E12
    const cMuted = rgb(78 / 255, 71 / 255, 86 / 255); // #4E4756
    const cLavender = rgb(246 / 255, 243 / 255, 250 / 255); // #F6F3FA
    const cCream = rgb(251 / 255, 249 / 255, 244 / 255); // #FBF9F4
    const cYellow = rgb(250 / 255, 204 / 255, 21 / 255); // #FACC15
    const cBorder = rgb(218 / 255, 206 / 255, 232 / 255);
    const cWhite = rgb(1, 1, 1);

    const PAGE_W = 595.28; // A4 portrait
    const PAGE_H = 841.89;
    const MARGIN = 36;
    const CONTENT_W = PAGE_W - MARGIN * 2;

    const frames = asset.storyboardFrames || [];
    const totalSec = frames.reduce((s, f) => s + (f.durationSec || 0), 0);
    const totalScenePages = Math.max(1, Math.ceil(frames.length / 2));
    const totalPages = 1 + (frames.length > 0 ? totalScenePages : 0);

    // Load Cranealo official logo + Client logo (if uploaded) for Co-Branded Export!
    const cranealoLogoRaw = await loadImageFileBytes([
      path.join(process.cwd(), "public", "cranealo-logo.png"),
    ]);
    const cranealoLogoImg = cranealoLogoRaw
      ? cranealoLogoRaw.isPng
        ? await pdfDoc.embedPng(cranealoLogoRaw.bytes)
        : await pdfDoc.embedJpg(cranealoLogoRaw.bytes)
      : null;

    const clientLogoRaw = asset.project.logoUrl
      ? await loadSketchBytes(asset.project.logoUrl)
      : null;
    const clientLogoImg = clientLogoRaw
      ? clientLogoRaw.isPng
        ? await pdfDoc.embedPng(clientLogoRaw.bytes)
        : await pdfDoc.embedJpg(clientLogoRaw.bytes)
      : null;

    // =========================================================================
    // PAGE 1: PORTADA CO-BRANDED (CRANEALO + CONTENIDO DE CLIENTE), REF Y GUION
    // =========================================================================
    const page1 = pdfDoc.addPage([PAGE_W, PAGE_H]);

    // Top Purple Brand Banner
    const BANNER_H = 82;
    page1.drawRectangle({
      x: 0,
      y: PAGE_H - BANNER_H,
      width: PAGE_W,
      height: BANNER_H,
      color: cPurple,
    });

    // Left: Cranealo Logo Badge + Title
    let leftTextX = MARGIN;
    if (cranealoLogoImg) {
      const boxSize = 44;
      const boxY = PAGE_H - BANNER_H + (BANNER_H - boxSize) / 2;
      page1.drawRectangle({
        x: MARGIN,
        y: boxY,
        width: boxSize,
        height: boxSize,
        color: cWhite,
      });
      const sc = Math.min((boxSize - 8) / cranealoLogoImg.width, (boxSize - 8) / cranealoLogoImg.height);
      const dw = cranealoLogoImg.width * sc;
      const dh = cranealoLogoImg.height * sc;
      page1.drawImage(cranealoLogoImg, {
        x: MARGIN + (boxSize - dw) / 2,
        y: boxY + (boxSize - dh) / 2,
        width: dw,
        height: dh,
      });
      leftTextX = MARGIN + boxSize + 12;
    }

    page1.drawText("CRANEALO STUDIO", {
      x: leftTextX,
      y: PAGE_H - 34,
      size: 12,
      font: fontBold,
      color: cYellow,
    });
    page1.drawText("STORYBOARD DE PRODUCCION", {
      x: leftTextX,
      y: PAGE_H - 49,
      size: 8.5,
      font: fontBold,
      color: cWhite,
    });
    const dateStr = new Date().toLocaleDateString("es-PA");
    page1.drawText(
      safeText(`${asset.code}  ·  ${frames.length} ESCENAS (${totalSec}s)  ·  ${dateStr}`),
      {
        x: leftTextX,
        y: PAGE_H - 64,
        size: 8,
        font: fontRegular,
        color: rgb(225 / 255, 212 / 255, 240 / 255),
      }
    );

    // Right: Co-branding "Contenido de" + Client Logo (or Client Name Badge)
    const rightLabel = "Contenido de";
    if (clientLogoImg) {
      const cBoxW = 78;
      const cBoxH = 44;
      const cBoxX = PAGE_W - MARGIN - cBoxW;
      const cBoxY = PAGE_H - BANNER_H + (BANNER_H - cBoxH) / 2;
      page1.drawRectangle({
        x: cBoxX,
        y: cBoxY,
        width: cBoxW,
        height: cBoxH,
        color: cWhite,
      });
      const sc = Math.min((cBoxW - 10) / clientLogoImg.width, (cBoxH - 8) / clientLogoImg.height);
      const dw = clientLogoImg.width * sc;
      const dh = clientLogoImg.height * sc;
      page1.drawImage(clientLogoImg, {
        x: cBoxX + (cBoxW - dw) / 2,
        y: cBoxY + (cBoxH - dh) / 2,
        width: dw,
        height: dh,
      });
      const lblW = fontOblique.widthOfTextAtSize(rightLabel, 9);
      page1.drawText(rightLabel, {
        x: cBoxX - lblW - 8,
        y: PAGE_H - BANNER_H / 2 - 3,
        size: 9,
        font: fontOblique,
        color: cWhite,
      });
    } else {
      const clientShort = safeText(asset.project.name.split("-")[0].trim()).slice(0, 26);
      const cText = `${rightLabel} ${clientShort}`;
      const tw = fontBold.widthOfTextAtSize(cText, 9.5);
      page1.drawText(cText, {
        x: PAGE_W - MARGIN - tw,
        y: PAGE_H - BANNER_H / 2 - 3,
        size: 9.5,
        font: fontBold,
        color: cWhite,
      });
    }

    let cursorY = PAGE_H - 110;

    // Title & Client
    const titleLines = wrapText(asset.title, fontBold, 18, CONTENT_W);
    for (const line of titleLines) {
      page1.drawText(line, {
        x: MARGIN,
        y: cursorY,
        size: 18,
        font: fontBold,
        color: cObsidian,
      });
      cursorY -= 22;
    }

    page1.drawText(
      safeText(`Cliente: ${asset.project.clientName}  ·  Proyecto: ${asset.project.name}`),
      {
        x: MARGIN,
        y: cursorY - 2,
        size: 10,
        font: fontRegular,
        color: cMuted,
      }
    );
    cursorY -= 26;

    // Reference URL Box (with clickable PDF URI link!)
    const refUrl = (asset.scriptReferences || "").trim();
    const refLines = wrapText(
      refUrl || "Sin enlace de referencia asignado.",
      fontRegular,
      9.5,
      CONTENT_W - 24
    );
    const refBoxH = 28 + Math.max(1, refLines.length) * 14;
    page1.drawRectangle({
      x: MARGIN,
      y: cursorY - refBoxH,
      width: CONTENT_W,
      height: refBoxH,
      color: cLavender,
      borderColor: cBorder,
      borderWidth: 1,
    });
    page1.drawText("REFERENCIA VISUAL (URL):", {
      x: MARGIN + 12,
      y: cursorY - 16,
      size: 8.5,
      font: fontBold,
      color: cPurple,
    });
    let refY = cursorY - 31;
    for (const rl of refLines) {
      page1.drawText(rl, {
        x: MARGIN + 12,
        y: refY,
        size: 9.5,
        font: fontRegular,
        color: refUrl ? cPurple : cMuted,
      });
      refY -= 13;
    }

    // Add clickable link annotation when URL is valid
    if (refUrl.startsWith("http")) {
      const linkAnnot = pdfDoc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [MARGIN + 10, cursorY - refBoxH + 4, MARGIN + CONTENT_W - 10, cursorY - 18],
        Border: [0, 0, 0],
        A: {
          Type: "Action",
          S: "URI",
          URI: PDFString.of(refUrl),
        },
      });
      const annotsKey = PDFName.of("Annots");
      page1.node.set(annotsKey, pdfDoc.context.obj([linkAnnot]));
    }

    cursorY -= refBoxH + 20;

    // Full Script Box (HOOK / CUERPO / CTA)
    page1.drawText("GUION COMPLETO (PARA CLIENTE Y FILMMAKER)", {
      x: MARGIN,
      y: cursorY,
      size: 10.5,
      font: fontBold,
      color: cPurple,
    });
    cursorY -= 12;

    const scriptBoxTop = cursorY;
    const scriptBoxBottom = 56;
    const scriptBoxH = scriptBoxTop - scriptBoxBottom;

    page1.drawRectangle({
      x: MARGIN,
      y: scriptBoxBottom,
      width: CONTENT_W,
      height: scriptBoxH,
      color: cCream,
      borderColor: cBorder,
      borderWidth: 1,
    });

    let sY = scriptBoxTop - 22;
    const hookFrames = frames.filter((f) => (f.section || "").toUpperCase() === "HOOK");
    const ctaFrames = frames.filter((f) => (f.section || "").toUpperCase() === "CTA");
    const bodyFrames = frames.filter(
      (f) =>
        (f.section || "").toUpperCase() !== "HOOK" &&
        (f.section || "").toUpperCase() !== "CTA"
    );

    const sections: Array<{ label: string; items: typeof frames }> = [];
    if (hookFrames.length > 0) sections.push({ label: "HOOK", items: hookFrames });
    if (bodyFrames.length > 0) sections.push({ label: "CUERPO", items: bodyFrames });
    if (ctaFrames.length > 0) sections.push({ label: "CTA", items: ctaFrames });

    for (const sec of sections) {
      if (sY < scriptBoxBottom + 24) break;
      page1.drawText(sec.label, {
        x: MARGIN + 16,
        y: sY,
        size: 9.5,
        font: fontBold,
        color: cPurple,
      });
      sY -= 15;

      for (const f of sec.items) {
        const lines = wrapText(f.scriptText || f.title, fontRegular, 10, CONTENT_W - 32);
        for (const l of lines) {
          if (sY < scriptBoxBottom + 16) break;
          page1.drawText(l, {
            x: MARGIN + 16,
            y: sY,
            size: 10,
            font: fontRegular,
            color: cObsidian,
          });
          sY -= 14;
        }
        sY -= 8;
      }
      sY -= 6;
    }

    // Footer Page 1
    page1.drawText(
      `Cranealo Studio · Storyboard secuencial (las escenas ilustradas inician en la pagina 2)   |   Pagina 1 de ${totalPages}`,
      {
        x: MARGIN,
        y: 26,
        size: 8,
        font: fontRegular,
        color: cMuted,
      }
    );

    // =========================================================================
    // PAGES 2+: EXACTLY 2 COMPLETE SCENES PER PAGE (ZERO CUTTING, CLEAR SEQUENCE)
    // =========================================================================
    for (let i = 0; i < frames.length; i += 2) {
      const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      const pageNum = 2 + Math.floor(i / 2);

      // Running Top Header (Co-Branded: Cranealo Logo + Contenido de Cliente)
      let hdrX = MARGIN;
      if (cranealoLogoImg) {
        const sc = Math.min(18 / cranealoLogoImg.width, 18 / cranealoLogoImg.height);
        page.drawImage(cranealoLogoImg, {
          x: MARGIN,
          y: PAGE_H - 36,
          width: cranealoLogoImg.width * sc,
          height: cranealoLogoImg.height * sc,
        });
        hdrX = MARGIN + 24;
      }
      page.drawText(
        safeText(`CRANEALO  |  Contenido de ${asset.project.name.split("-")[0].trim()}  ·  ${asset.title}`).slice(0, 82),
        {
          x: hdrX,
          y: PAGE_H - 31,
          size: 8.5,
          font: fontBold,
          color: cPurple,
        }
      );
      const pgLabel = `Pagina ${pageNum} de ${totalPages}`;
      page.drawText(pgLabel, {
        x: PAGE_W - MARGIN - fontRegular.widthOfTextAtSize(pgLabel, 8.5),
        y: PAGE_H - 32,
        size: 8.5,
        font: fontRegular,
        color: cMuted,
      });
      page.drawLine({
        start: { x: MARGIN, y: PAGE_H - 40 },
        end: { x: PAGE_W - MARGIN, y: PAGE_H - 40 },
        thickness: 1,
        color: cBorder,
      });

      const pair = frames.slice(i, i + 2);
      const ROW_H = 362;
      const ROW_GAP = 16;

      for (let slot = 0; slot < pair.length; slot++) {
        const frame = pair[slot];
        const sceneNumber = i + slot + 1;
        const rowTop = PAGE_H - 52 - slot * (ROW_H + ROW_GAP);
        const rowBottom = rowTop - ROW_H;

        // Outer Card
        page.drawRectangle({
          x: MARGIN,
          y: rowBottom,
          width: CONTENT_W,
          height: ROW_H,
          color: cWhite,
          borderColor: cBorder,
          borderWidth: 1,
        });

        // Claqueta Header Bar
        const HEADER_H = 26;
        page.drawRectangle({
          x: MARGIN,
          y: rowTop - HEADER_H,
          width: CONTENT_W,
          height: HEADER_H,
          color: cObsidian,
        });
        page.drawText(
          safeText(`${frame.sceneLabel}   ·   ${(frame.section || "ESCENA").toUpperCase()}`),
          {
            x: MARGIN + 12,
            y: rowTop - 17,
            size: 9.5,
            font: fontBold,
            color: cWhite,
          }
        );
        const rightMeta = `${frame.durationSec || 4}s   |   #${String(sceneNumber).padStart(2, "0")}`;
        page.drawText(rightMeta, {
          x: MARGIN + CONTENT_W - 12 - fontBold.widthOfTextAtSize(rightMeta, 9.5),
          y: rowTop - 17,
          size: 9.5,
          font: fontBold,
          color: cYellow,
        });

        // Left Column: 9:16 Sketch Box (fits 100% cleanly without cropping!)
        const IMG_BOX_X = MARGIN + 12;
        const IMG_BOX_Y = rowBottom + 12;
        const IMG_BOX_W = 176;
        const IMG_BOX_H = ROW_H - HEADER_H - 24; // 312pt (~9:16)

        page.drawRectangle({
          x: IMG_BOX_X,
          y: IMG_BOX_Y,
          width: IMG_BOX_W,
          height: IMG_BOX_H,
          color: cCream,
          borderColor: cBorder,
          borderWidth: 0.75,
        });

        const sketch = await loadSketchBytes(frame.imageUrl);
        if (sketch) {
          try {
            const embedded = sketch.isPng
              ? await pdfDoc.embedPng(sketch.bytes)
              : await pdfDoc.embedJpg(sketch.bytes);
            const scale = Math.min(
              IMG_BOX_W / embedded.width,
              IMG_BOX_H / embedded.height
            );
            const drawW = embedded.width * scale;
            const drawH = embedded.height * scale;
            const drawX = IMG_BOX_X + (IMG_BOX_W - drawW) / 2;
            const drawY = IMG_BOX_Y + (IMG_BOX_H - drawH) / 2;
            page.drawImage(embedded, {
              x: drawX,
              y: drawY,
              width: drawW,
              height: drawH,
            });
          } catch {
            page.drawText("Bosquejo no disponible", {
              x: IMG_BOX_X + 34,
              y: IMG_BOX_Y + IMG_BOX_H / 2,
              size: 9,
              font: fontOblique,
              color: cMuted,
            });
          }
        } else {
          page.drawText("Sin bosquejo ilustrado", {
            x: IMG_BOX_X + 38,
            y: IMG_BOX_Y + IMG_BOX_H / 2,
            size: 9,
            font: fontOblique,
            color: cMuted,
          });
        }

        // Right Column: Camera + Title + Qué se graba + Guion + Nota Filmmaker
        const TEXT_X = IMG_BOX_X + IMG_BOX_W + 16;
        const TEXT_W = MARGIN + CONTENT_W - TEXT_X - 14;
        let ty = rowTop - HEADER_H - 18;

        // Camera badge
        const camStr = safeText(`CAMARA: ${frame.cameraNote || "Plano Medio"}`);
        page.drawText(camStr, {
          x: TEXT_X,
          y: ty,
          size: 8.5,
          font: fontBold,
          color: cViolet,
        });
        ty -= 18;

        // Scene Title
        const tLines = wrapText(frame.title, fontBold, 12, TEXT_W).slice(0, 2);
        for (const tl of tLines) {
          page.drawText(tl, {
            x: TEXT_X,
            y: ty,
            size: 12,
            font: fontBold,
            color: cObsidian,
          });
          ty -= 15;
        }
        ty -= 4;

        // Visual Action (Qué se graba)
        page.drawText("QUE SE GRABA (IDEA VISUAL):", {
          x: TEXT_X,
          y: ty,
          size: 8,
          font: fontBold,
          color: cPurple,
        });
        ty -= 12;
        const vLines = wrapText(frame.visualPrompt, fontRegular, 9, TEXT_W).slice(0, 6);
        for (const vl of vLines) {
          page.drawText(vl, {
            x: TEXT_X,
            y: ty,
            size: 9,
            font: fontRegular,
            color: cMuted,
          });
          ty -= 12;
        }
        ty -= 8;

        // Script / Voiceover Callout
        if (frame.scriptText && ty > rowBottom + 54) {
          const sLines = wrapText(`"${frame.scriptText}"`, fontRegular, 9.5, TEXT_W - 16).slice(
            0,
            6
          );
          const boxH = 18 + sLines.length * 12.5;
          if (ty - boxH > rowBottom + 24) {
            page.drawRectangle({
              x: TEXT_X,
              y: ty - boxH,
              width: TEXT_W,
              height: boxH,
              color: cLavender,
              borderColor: cBorder,
              borderWidth: 0.75,
            });
            page.drawText("GUION / LOCUCION:", {
              x: TEXT_X + 8,
              y: ty - 12,
              size: 7.5,
              font: fontBold,
              color: cPurple,
            });
            let sy2 = ty - 24;
            for (const sl of sLines) {
              page.drawText(sl, {
                x: TEXT_X + 8,
                y: sy2,
                size: 9.5,
                font: fontRegular,
                color: cObsidian,
              });
              sy2 -= 12.5;
            }
            ty -= boxH + 10;
          }
        }

        // Filmmaker Notes
        if (frame.notes && ty > rowBottom + 18) {
          const nLines = wrapText(`Nota Filmmaker: ${frame.notes}`, fontOblique, 8.5, TEXT_W).slice(
            0,
            2
          );
          for (const nl of nLines) {
            if (ty < rowBottom + 12) break;
            page.drawText(nl, {
              x: TEXT_X,
              y: ty,
              size: 8.5,
              font: fontOblique,
              color: cMuted,
            });
            ty -= 11;
          }
        }
      }
    }

    const pdfBytes = await pdfDoc.save();
    const safeFileName = `Storyboard_${asset.code}_${asset.title}`
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 64);

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFileName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/assets/[id]/storyboard/pdf error:", error);
    return NextResponse.json(
      { error: "Error generando el PDF del storyboard" },
      { status: 500 }
    );
  }
}
