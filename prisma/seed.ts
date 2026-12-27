import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Sembrando base de datos de Cranealo Studio (PROMED + Radar + Demos)...");

  await prisma.notificationLog.deleteMany();
  await prisma.inboundMessage.deleteMany();
  await prisma.storyboardFrame.deleteMany();
  await prisma.todoItem.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.assetVersion.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.videoScriptDoc.deleteMany();
  await prisma.contentGrid.deleteMany();
  await prisma.metricoolReport.deleteMany();
  await prisma.project.deleteMany();

  const projectPromed = await prisma.project.create({
    data: {
      name: "PROMED — Centroamérica y el Caribe",
      clientName: "Liz Herrera (PROMED)",
      clientEmail: "lherrera@promed-sa.com",
      clientPhone: "+507 6210 8830",
      brandColor: "#005EB8",
      driveFolderName: "Google Drive / Clientes Cranealo / PROMED / 2026",
      driveFolderUrl: "https://drive.google.com/drive/folders/promed-2026",
      brandGuidelines:
        "Fechas nacionales con imágenes generales de Panamá · Símbolos patrios correctos y completos · Números de fecha en un solo color · Tipografía Montserrat · 'PROMED CARE' como título principal en servicio técnico · Logo GE HealthCare en morado · Títulos abajo, sin recuadro azul grande · Videos con intro/outro, logo PROMED fijo y nombre del especialista en pantalla · Evitar imágenes con sangre en IG · Día de Duelo Nacional con tono sobrio.",
      status: "ACTIVE",
    },
  });

  const projectRadar = await prisma.project.create({
    data: {
      name: "Radar Corporation — Remodelaciones",
      clientName: "Carlos Navarro (Radar Corp)",
      clientEmail: "cnavarro@radarcorp.pa",
      clientPhone: "+507 6812 4401",
      brandColor: "#4C2371",
      driveFolderName: "Google Drive / Clientes Cranealo / Radar Corporation / Guiones 2026",
      driveFolderUrl: "https://drive.google.com/drive/folders/radar-corp-2026",
      brandGuidelines:
        "Mostrar siempre antes y después reales de obra · Resaltar calidad en preparación de superficies, pisos, iluminación y baños · Cierre siempre con llamado a solicitar cotización con Radar Corporation.",
      status: "ACTIVE",
    },
  });

  const projectKonsul = await prisma.project.create({
    data: {
      name: "Growth & Paid Media — Kônsul AI",
      clientName: "Andrés Salazar",
      clientEmail: "andres@konsul.ai",
      clientPhone: "+57 310 554 2200",
      brandColor: "#06BFA7",
      driveFolderName: "Google Drive / Clientes Cranealo / Konsul AI / 2026",
      driveFolderUrl: "https://drive.google.com/drive/folders/konsul-2026",
      brandGuidelines:
        "Estilo ejecutivo B2B con acento turquesa #06BFA7 · Enfoque en ROI y ahorro de horas operativas.",
      status: "ACTIVE",
    },
  });

  // Historical Metricool Report for PROMED (from user's real Sept 2026 PDF!)
  await prisma.metricoolReport.create({
    data: {
      projectId: projectPromed.id,
      fileName: "Social_Media_Insights_PROMED_Sept_2026.pdf",
      periodLabel: "01 sept 26 - 30 sept 26",
      summaryJson: JSON.stringify({
        followersTotal: "72.27K (+0.33%)",
        impressionsTotal: "207.97K (-38.43%)",
        interactionsTotal: "9,078 (+132.59%)",
        linkedinEngagement: "25.94 (+153.90%) · 7,308 clics",
        igReelsEngagement: "6.54 (+26.45%) · +150% volumen",
        storiesTrend: "-71.77% impresiones (usar solo con stickers interactivos)",
        topPost: "Congreso Hospital del Niño (3,567 imp. IG / 1,017 int. LI)",
        topReel: "RAM 200 tecnología biomédica (1,379 vistas, 9.1 eng.)",
        topPaidCampaign: "Servicio Técnico / PROMED CARE (40.85k imp., 1,003 clics) & Metrología (9 leads)",
        audience: "IG: 56.7% Panamá · FB: Nicaragua 19%, Guatemala 16%, El Salvador 13.5%, R.D. 11.7%",
      }),
      topInsights:
        "1) Recaps de eventos con fotos reales lideran impresiones e interacciones (3.567 imp.) → priorizar carruseles con fotos reales.\n2) LinkedIn explotó a 25.94 engagement (+154%) y 7.308 clics → incluir LinkedIn en la mayoría de piezas técnicas e institucionales.\n3) Reels crecieron +26% en engagement (6.54) → subir cuota a 6 Reels/mes.\n4) Historias cayeron 72% → usar como apoyo con encuestas y cuentas regresivas.\n5) Servicio Técnico (PROMED CARE) y Metrología lideran pauta y leads → reforzar pilares de conversión.",
    },
  });

  // Historical Content Grid in Drive for PROMED (so the wizard can reference previous grids!)
  await prisma.contentGrid.create({
    data: {
      projectId: projectPromed.id,
      title: "PLAN ESTRATÉGICO DE CONTENIDO ORGÁNICO — DICIEMBRE PROMED",
      monthLabel: "Diciembre 2026",
      horizonDays: 30,
      objective:
        "Cerrar 2026 con cercanía y emoción a través de la campaña Día de las Madres «Mamá, así te ven mis ojos», efemérides de salud con ángulo de producto, NEXUS Summit AVANTE 2026 y leads para PROMED CARE y Metrología.",
      keyDates:
        "01/12 Día Mundial del Sida · 01-03/12 NEXUS Summit AVANTE · 03/12 Discapacidad · 08/12 Día de las Madres Panamá · 12/12 Cobertura Sanitaria Universal · 20/12 Duelo Nacional · 25/12 Navidad · 31/12 Fin de Año.",
      metricoolLearnings:
        "Recaps de eventos lideran impresiones (3,567) · LinkedIn +154% engagement (25.94) · Reels IG +26% engagement (6.54) · PROMED CARE 40.85k imp. en pauta.",
      clientRequests:
        "Liz Herrera: Campaña «Mamá, así te ven mis ojos» (8/12) · Anabelle Carite: Elastografía GE HealthCare.",
      brandFeedbackRules:
        "Tipografía Montserrat · Títulos abajo sin recuadro azul grande · Logo GE HealthCare en morado · Cuidado con imágenes con sangre en IG.",
      pendingConfirmations:
        "Confirmar stand NEXUS Summit, menú VIH por país, horarios 24 y 31/12.",
      googleSheetName: "Parrilla_PROMED_Diciembre_2026.gsheet",
      googleSheetUrl: "https://docs.google.com/spreadsheets/d/promed-dic-2026",
      syncStatus: "SYNCED_DRIVE_READY",
      rowsJson: JSON.stringify([
        {
          n: 1,
          fecha: "2026-12-01",
          dia: "Martes",
          pilar: "Efemérides de Salud",
          formato: "Post Estático",
          canales: "IG, FB, LI",
          tema: "Día Mundial del Sida (1 dic): «Acabar con el sida empieza por el acceso»",
          copy: "❤️ Hoy, Día Mundial del Sida, nos sumamos al llamado de ONUSIDA. En PROMED acompañamos a los laboratorios de la región con diagnóstico molecular GeneXpert®.",
          hashtags: "#DiaMundialDelSida #VIH #GeneXpert #PROMED",
          cta: "Escríbenos para conocer el menú de pruebas disponible.",
          estado: "Pendiente",
        },
        {
          n: 2,
          fecha: "2026-12-03",
          dia: "Jueves",
          pilar: "Efemérides de Salud",
          formato: "Carrusel",
          canales: "IG, FB, LI",
          tema: "Día Internacional de las Personas con Discapacidad: 4 claves para una salud accesible",
          copy: "♿ Una salud inclusiva empieza por espacios, equipos y procesos pensados para todas las personas. Desliza y conoce 4 claves 👉",
          hashtags: "#SaludAccesible #Inclusion #CDPD20 #PROMED",
          cta: "Comparte este carrusel y suma a una salud sin barreras.",
          estado: "Pendiente",
        },
        {
          n: 3,
          fecha: "2026-12-08",
          dia: "Martes",
          pilar: "Campaña Día de las Madres",
          formato: "Video / Reel",
          canales: "IG, FB, LI",
          tema: "Video principal: «Mamá, así te ven mis ojos»",
          copy: "💖 Nadie describe a una mamá como lo hace su hijo. «Mamá, así te ven mis ojos.» ¡Feliz Día de las Madres! 🇵🇦✨",
          hashtags: "#MamaAsiTeVenMisOjos #DiaDeLaMadrePanama #PROMED",
          cta: "Mira el video completo y comenta qué frase te dice siempre tu mamá.",
          estado: "Pendiente",
        },
        {
          n: 4,
          fecha: "2026-12-09",
          dia: "Miércoles",
          pilar: "PROMED CARE / Servicio Técnico",
          formato: "Carrusel",
          canales: "IG, FB, LI",
          tema: "PROMED CARE: 5 señales de que tu equipo necesita mantenimiento antes de cerrar el año",
          copy: "🛠️ PROMED CARE | Cierra el año con tus equipos en óptimas condiciones. Desliza y revisa las 5 señales clave 👉",
          hashtags: "#PROMEDCARE #ServicioTecnico #IngenieriaBiomedica #PROMED",
          cta: "Escríbenos y agenda tu mantenimiento preventivo.",
          estado: "Pendiente",
        },
      ]),
      ephemerisJson: JSON.stringify([
        { fecha: "2026-12-01", evento: "Día Mundial del Sida", tipo: "Efeméride", alcance: "Internacional", idea: "Diagnóstico molecular GeneXpert®" },
        { fecha: "2026-12-08", evento: "Día de las Madres", tipo: "Feriado Nacional", alcance: "Panamá", idea: "Campaña «Mamá, así te ven mis ojos»" },
        { fecha: "2026-12-20", evento: "Día de Duelo Nacional", tipo: "Duelo Nacional", alcance: "Panamá", idea: "Mensaje institucional sobrio" },
      ]),
    },
  });

  // Historical Video Script Doc for Radar Corporation
  await prisma.videoScriptDoc.create({
    data: {
      projectId: projectRadar.id,
      campaignName: "Campaña Remodelaciones — Mes Actual",
      monthLabel: "Diciembre 2026",
      videoCount: 2,
      googleDocName: "Guiones_Radar_Corporation_Dic2026.gdoc",
      googleDocUrl: "https://docs.google.com/document/d/radar-guiones-dic2026",
      syncStatus: "SYNCED_DRIVE_READY",
      rawScript: `VIDEO 1 - ACABADO\n\nHOOK\nUn buen acabado no comienza con la pintura, comienza con la preparación de la pared.\n\nCUERPO\nAntes de aplicar la pintura, hay varios pasos que hacen la diferencia. Primero, revisamos la superficie, corregimos las imperfecciones y realizamos los resanes necesarios. Después, viene el lijado y la preparación de la pared para conseguir una base uniforme.\n\nCTA\nEn Radar Corporation cuidamos cada etapa de tu proyecto. Contáctanos y solicita tu cotización.\n\nREFERENCIAS: https://vt.tiktok.com/ZSgpQftCq/`,
      parsedVideosJson: JSON.stringify([
        {
          number: 1,
          title: "VIDEO 1 - ACABADO",
          hook: "Un buen acabado no comienza con la pintura, comienza con la preparación de la pared.",
          body: "Antes de aplicar la pintura, hay varios pasos que hacen la diferencia. Primero, revisamos la superficie, corregimos las imperfecciones y realizamos los resanes necesarios. Después, viene el lijado y la preparación de la pared para conseguir una base uniforme.",
          cta: "En Radar Corporation cuidamos cada etapa de tu proyecto. Contáctanos y solicita tu cotización.",
          references: "https://vt.tiktok.com/ZSgpQftCq/",
        },
      ]),
    },
  });

  // =========================================================================
  // ASSET 1: Radar Corporation Video 1 (with consistent SVG Storyboard READY!)
  // =========================================================================
  const assetReel = await prisma.asset.create({
    data: {
      projectId: projectRadar.id,
      code: "N.º 01",
      title: "VIDEO 1 - ACABADO (Radar Corporation)",
      description:
        "Reel vertical 9:16 mostrando el proceso real de preparación de paredes, resane, lijado y acabado profesional.",
      type: "VIDEO",
      platform: "IG_REELS",
      stage: "CLIENT_REVIEW",
      storyboardStatus: "READY",
      scriptHook:
        "Un buen acabado no comienza con la pintura, comienza con la preparación de la pared.",
      scriptBody:
        "Antes de aplicar la pintura, hay varios pasos que hacen la diferencia. Primero, revisamos la superficie, corregimos las imperfecciones y realizamos los resanes necesarios. Después, viene el lijado y la preparación de la pared para conseguir una base uniforme.",
      scriptCta:
        "En Radar Corporation cuidamos cada etapa de tu proyecto para lograr resultados que marquen la diferencia. Contáctanos y solicita tu cotización.",
      scriptReferences: "https://vt.tiktok.com/ZSgpQftCq/",
      googleDocUrl: "https://docs.google.com/document/d/radar-guiones-dic2026",
      caption:
        "Un buen acabado no comienza con la pintura, comienza con la preparación de la pared. ✨ En Radar Corporation cuidamos cada etapa de tu remodelación.\n\nEscríbenos y solicita tu cotización.",
      ctaText: "Solicita tu cotización →",
      magicToken: "crn_reel_origen_01",
      approveToken: "apr_reel_origen_01",
      position: 0,
    },
  });

  await prisma.assetVersion.create({
    data: {
      assetId: assetReel.id,
      versionNumber: 1,
      fileUrl: "demo://reel-v1",
      thumbnailUrl: "/demo/carousel-v1.svg",
      mimeType: "video/mp4",
      durationSec: 15,
      fps: 24,
      width: 1080,
      height: 1920,
      notes: "Primer corte con hook clásico y subtítulos estándar.",
    },
  });

  const reelV2 = await prisma.assetVersion.create({
    data: {
      assetId: assetReel.id,
      versionNumber: 2,
      fileUrl: "demo://reel-v2",
      thumbnailUrl: "/demo/carousel-v2.svg",
      mimeType: "video/mp4",
      durationSec: 15,
      fps: 24,
      width: 1080,
      height: 1920,
      notes:
        "Corte v2: Tipografía 3D en amarillo ácido, ritmo acelerado y píldora de remate blanca.",
    },
  });

  const c1 = await prisma.comment.create({
    data: {
      assetId: assetReel.id,
      versionId: reelV2.id,
      authorName: "Carlos Navarro (Radar Corp)",
      authorRole: "CLIENT",
      visibility: "CLIENT",
      source: "WHATSAPP_AUDIO",
      body: "Me encanta el ritmo en el segundo 00:03, bajemos 10% la música cuando entra la voz de la preparación de pared.",
      audioTranscript:
        "Hola equipo, vi el corte 2 en el link. Me encanta el ritmo en el segundo 3, bajemos un 10% la música cuando entra la voz.",
      timestampSec: 3.25,
      frameNumber: 78,
      posX: 52,
      posY: 42,
      drawingData: JSON.stringify([
        { type: "rect", color: "#FACC15", x: 22, y: 32, w: 56, h: 18 },
      ]),
    },
  });

  await prisma.todoItem.create({
    data: {
      assetId: assetReel.id,
      commentId: c1.id,
      title: "Bajar música -10% al entrar la voz (00:03:06)",
      assignee: "Mateo (Editor)",
      priority: "HIGH",
      completed: false,
      timestampSec: 3.25,
    },
  });

  await prisma.comment.create({
    data: {
      assetId: assetReel.id,
      versionId: reelV2.id,
      authorName: "Diego (Dir. Creativo)",
      authorRole: "TEAM",
      visibility: "INTERNAL",
      source: "WEB",
      body: "NOTA INTERNA: Revisar LUT de color en el plano 2 antes de exportar master ProRes.",
      timestampSec: 6.0,
      frameNumber: 144,
      posX: 30,
      posY: 55,
    },
  });

  await prisma.storyboardFrame.createMany({
    data: [
      {
        assetId: assetReel.id,
        orderIndex: 0,
        sceneLabel: "ESCENA 01",
        section: "HOOK",
        title: "Gancho Visual — Pared Antes de Pintar",
        visualType: "HOOK_TEXT",
        onScreenText: "NO EMPIEZA CON LA PINTURA",
        visualPrompt:
          "Plano medio en obra: mano pasando sobre pared sin preparar mientras entra titular gigante de alto contraste.",
        scriptText:
          "Un buen acabado no comienza con la pintura, comienza con la preparación de la pared.",
        durationSec: 3,
        cameraNote: "24mm · Zoom rápido al detalle",
        accentColor: "#FACC15",
        notes: "Detener el scroll en los primeros 2 segundos.",
      },
      {
        assetId: assetReel.id,
        orderIndex: 1,
        sceneLabel: "ESCENA 02",
        section: "CUERPO",
        title: "Proceso: Revisión y Resane",
        visualType: "CLOSEUP_PROCESS",
        onScreenText: "PASO 1: REVISIÓN Y RESANE",
        visualPrompt:
          "Primer plano de técnico corrigiendo imperfecciones con espátula y luz rasante sobre la superficie.",
        scriptText:
          "Primero, revisamos la superficie, corregimos las imperfecciones y realizamos los resanes necesarios.",
        durationSec: 4,
        cameraNote: "50mm · Detalle táctil en cámara lenta",
        accentColor: "#7E4CA5",
        notes: "Incluir sonido ambiente limpio de espátula.",
      },
      {
        assetId: assetReel.id,
        orderIndex: 2,
        sceneLabel: "ESCENA 03",
        section: "CUERPO",
        title: "Antes vs Después — Lijado y Base Uniforme",
        visualType: "SPLIT_BEFORE_AFTER",
        onScreenText: "BASE 100% UNIFORME",
        visualPrompt:
          "Transición limpia de pared lijada a acabado final impecable con división vertical de contraste.",
        scriptText:
          "Después, viene el lijado y la preparación de la pared para conseguir un acabado limpio y profesional.",
        durationSec: 4,
        cameraNote: "Panorámica suave + Split vertical",
        accentColor: "#00D294",
        notes: "Mostrar nitidez del acabado final.",
      },
      {
        assetId: assetReel.id,
        orderIndex: 3,
        sceneLabel: "ESCENA 04",
        section: "CTA",
        title: "Cierre de Marca + Cotización",
        visualType: "CTA_BRAND",
        onScreenText: "SOLICITA TU COTIZACIÓN",
        visualPrompt:
          "Plano abierto del espacio terminado con logo Radar Corporation y botón visual de contacto.",
        scriptText:
          "En Radar Corporation cuidamos cada etapa de tu proyecto. Contáctanos y solicita tu cotización.",
        durationSec: 4,
        cameraNote: "Plano abierto · Zona segura IG/TikTok",
        accentColor: "#4C2371",
        notes: "Dejar 260px libres abajo para UI de Reels.",
      },
    ],
  });

  await prisma.notificationLog.createMany({
    data: [
      {
        assetId: assetReel.id,
        channel: "WHATSAPP",
        recipient: "+507 6812 4401",
        messagePreview:
          'Hola Carlos 👋 Ya está lista la v2 de "VIDEO 1 - ACABADO (Radar Corporation)". Puedes aprobarla en 1 clic aquí mismo o abrir el visualizador sin contraseñas.',
        magicUrl: "/r/crn_reel_origen_01",
        approveUrl: "/api/magic/apr_reel_origen_01/approve",
        status: "DELIVERED",
      },
      {
        assetId: assetReel.id,
        channel: "EMAIL",
        recipient: "cnavarro@radarcorp.pa",
        subject: "[Cranealo] Nueva versión v2 lista para revisión: VIDEO 1 - ACABADO (N.º 01)",
        messagePreview:
          "Responde directamente a este correo para dejar tus comentarios automáticamente en la pieza, o usa los botones de acción rápida.",
        magicUrl: "/r/crn_reel_origen_01",
        approveUrl: "/api/magic/apr_reel_origen_01/approve",
        status: "DELIVERED",
      },
    ],
  });

  // =========================================================================
  // ASSET 2: Carrusel PROMED (IMAGE, CREATIVE_TEAM, v1 + v2 para Diff Comparator!)
  // =========================================================================
  const assetCarousel = await prisma.asset.create({
    data: {
      projectId: projectPromed.id,
      code: "N.º 02",
      title: 'Carrusel 4:5: "PROMED CARE — 5 Señales de Mantenimiento"',
      description:
        "Carrusel educativo para Instagram Feed y LinkedIn comparando v1 vs v2 con alto contraste.",
      type: "IMAGE",
      platform: "IG_FEED",
      stage: "CREATIVE_TEAM",
      caption:
        "🛠️ PROMED CARE | Cierra el año con tus equipos médicos en óptimas condiciones. Desliza y revisa las 5 señales clave →",
      ctaText: "Agenda tu mantenimiento preventivo",
      magicToken: "crn_carrusel_meta_02",
      approveToken: "apr_carrusel_meta_02",
      position: 0,
    },
  });

  await prisma.assetVersion.createMany({
    data: [
      {
        assetId: assetCarousel.id,
        versionNumber: 1,
        fileUrl: "/demo/carousel-v1.svg",
        thumbnailUrl: "/demo/carousel-v1.svg",
        mimeType: "image/svg+xml",
        durationSec: 0,
        width: 1080,
        height: 1350,
        notes: "Versión inicial v1.",
      },
      {
        assetId: assetCarousel.id,
        versionNumber: 2,
        fileUrl: "/demo/carousel-v2.svg",
        thumbnailUrl: "/demo/carousel-v2.svg",
        mimeType: "image/svg+xml",
        durationSec: 0,
        width: 1080,
        height: 1350,
        notes: "v2: Contraste optimizado y sello destacado.",
      },
    ],
  });

  // =========================================================================
  // ASSET 3: LinkedIn B2B Kônsul (APPROVED)
  // =========================================================================
  const assetLinkedIn = await prisma.asset.create({
    data: {
      projectId: projectKonsul.id,
      code: "N.º 03",
      title: 'LinkedIn B2B: "+320% ROI en 90 Días"',
      description:
        "Pieza ejecutiva horizontal 1200x628 aprobada por cliente vía 1-clic en WhatsApp.",
      type: "IMAGE",
      platform: "LINKEDIN",
      stage: "APPROVED",
      caption:
        "Reducimos en 68% las horas de revisión creativa eliminando correos interminables. Resultado: +320% ROI en 90 días. 🚀",
      ctaText: "Solicitar auditoría",
      magicToken: "crn_linkedin_roi_04",
      approveToken: "apr_linkedin_roi_04",
      position: 0,
    },
  });

  await prisma.assetVersion.create({
    data: {
      assetId: assetLinkedIn.id,
      versionNumber: 1,
      fileUrl: "/demo/linkedin-roi.svg",
      thumbnailUrl: "/demo/linkedin-roi.svg",
      mimeType: "image/svg+xml",
      durationSec: 0,
      width: 1200,
      height: 628,
      notes: "Arte final aprobado en 1 clic.",
    },
  });

  // =========================================================================
  // ASSET 4: Packaging / Arte PROMED (DIRECTION)
  // =========================================================================
  const assetPackaging = await prisma.asset.create({
    data: {
      projectId: projectPromed.id,
      code: "N.º 04",
      title: "Arte Efeméride: Día Mundial del Sida (GeneXpert®)",
      description: "Post estático para IG, FB y LinkedIn en revisión de Dirección.",
      type: "IMAGE",
      platform: "GENERAL",
      stage: "DIRECTION",
      caption:
        "❤️ Hoy, Día Mundial del Sida, nos sumamos al llamado de ONUSIDA: «Acabar con el sida empieza por el acceso».",
      ctaText: "Conoce el menú de pruebas",
      magicToken: "crn_packaging_05",
      approveToken: "apr_packaging_05",
      position: 0,
    },
  });

  await prisma.assetVersion.create({
    data: {
      assetId: assetPackaging.id,
      versionNumber: 1,
      fileUrl: "/demo/packaging-v1.svg",
      thumbnailUrl: "/demo/packaging-v1.svg",
      mimeType: "image/svg+xml",
      durationSec: 0,
      width: 1200,
      height: 900,
      notes: "Arte para revisión interna antes de enviar a Liz Herrera.",
    },
  });

  // Inbound Messages
  await prisma.inboundMessage.createMany({
    data: [
      {
        projectId: projectRadar.id,
        assetId: assetReel.id,
        channel: "WHATSAPP_AUDIO",
        senderName: "Carlos Navarro (Radar Corp)",
        senderContact: "+507 6812 4401",
        rawContent: "Nota de voz (0:19) — WhatsApp Webhook",
        audioDuration: 19,
        transcript:
          "Chicos, buenísimo el storyboard y el corte 2! Solo un detalle al final: agreguemos el WhatsApp de cotizaciones debajo del logo de Radar.",
        status: "UNPROCESSED",
      },
      {
        projectId: projectPromed.id,
        assetId: assetCarousel.id,
        channel: "EMAIL_REPLY",
        senderName: "Liz Herrera (PROMED)",
        senderContact: "lherrera@promed-sa.com",
        subject: "Re: [Cranealo] Revisión Carrusel PROMED CARE (N.º 02)",
        rawContent:
          "Hola equipo, recuerden dejar 'PROMED CARE' como título principal y sin recuadro azul grande debajo. Con eso queda aprobado!",
        status: "UNPROCESSED",
      },
    ],
  });

  console.log("✅ Seed completado: PROMED, Radar Corporation, Kônsul, Metricool + Parrilla histórica.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
