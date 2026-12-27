import JSZip from "jszip";
import { escapeXml } from "./office-xml";

export interface SlideDefinition {
  title: string;
  subtitle?: string;
  bullets?: string[];
  body?: string;
  notes?: string;
  layout?: "title" | "content" | "two_column";
}

export type DeckTheme = "light" | "dark" | "corporate" | "academic";

const DECK_THEMES: Record<
  DeckTheme,
  { bg: string; accent: string; titleColor: string; textColor: string; mutedColor: string }
> = {
  light: {
    bg: "FFFFFF",
    accent: "2563EB",
    titleColor: "0F172A",
    textColor: "334155",
    mutedColor: "64748B",
  },
  dark: {
    bg: "0F172A",
    accent: "38BDF8",
    titleColor: "F8FAFC",
    textColor: "CBD5E1",
    mutedColor: "94A3B8",
  },
  corporate: {
    bg: "F8FAFC",
    accent: "1F4E78",
    titleColor: "0F172A",
    textColor: "1E293B",
    mutedColor: "475569",
  },
  academic: {
    bg: "FFFDF7",
    accent: "7C2D12",
    titleColor: "1C1917",
    textColor: "292524",
    mutedColor: "57534E",
  },
};

export function parseMarkdownToSlides(title: string, markdown: string): SlideDefinition[] {
  const sections = markdown
    .replace(/\r\n/g, "\n")
    .split(/\n---+\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const slides: SlideDefinition[] = [];
  for (const sec of sections) {
    const lines = sec.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    let slideTitle = "";
    const bullets: string[] = [];
    const bodyLines: string[] = [];
    for (const line of lines) {
      const h = /^#{1,3}\s+(.+)$/.exec(line);
      if (h && !slideTitle) {
        slideTitle = h[1];
        continue;
      }
      const b = /^[-*•]\s+(.+)$/.exec(line);
      if (b) {
        bullets.push(b[1]);
      } else {
        bodyLines.push(line);
      }
    }
    slides.push({
      title: slideTitle || title || `Slide ${slides.length + 1}`,
      bullets: bullets.length > 0 ? bullets : undefined,
      body: bodyLines.length > 0 ? bodyLines.join("\n") : undefined,
      layout: slides.length === 0 && bullets.length === 0 ? "title" : "content",
    });
  }
  return slides.length > 0
    ? slides
    : [{ title: title || "Presentation", subtitle: markdown.slice(0, 200), layout: "title" }];
}

function buildSlideXml(
  slide: SlideDefinition,
  index: number,
  total: number,
  palette: (typeof DECK_THEMES)[DeckTheme]
): string {
  const isTitleSlide = slide.layout === "title" || (!slide.layout && index === 0 && !slide.bullets?.length);
  const columns = slide.layout === "two_column" ? ' numCol="2" spcCol="365760"' : "";
  const titleLines = `<a:p><a:r><a:rPr lang="en-US" sz="${isTitleSlide ? 4000 : 2800}" b="1"><a:solidFill><a:srgbClr val="${palette.titleColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(slide.title)}</a:t></a:r></a:p>`;

  const contentParas: string[] = [];
  if (slide.subtitle) {
    contentParas.push(
      `<a:p><a:r><a:rPr lang="en-US" sz="${isTitleSlide ? 2200 : 1800}"><a:solidFill><a:srgbClr val="${palette.mutedColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(slide.subtitle)}</a:t></a:r></a:p>`
    );
  }
  if (slide.body) {
    for (const line of slide.body.split("\n").filter(Boolean)) {
      contentParas.push(
        `<a:p><a:spcAft><a:spcPts val="800"/></a:spcAft><a:r><a:rPr lang="en-US" sz="1800"><a:solidFill><a:srgbClr val="${palette.textColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
      );
    }
  }
  for (const bullet of slide.bullets ?? []) {
    contentParas.push(
      `<a:p><a:spcAft><a:spcPts val="1000"/></a:spcAft><a:r><a:rPr lang="en-US" sz="1900"><a:solidFill><a:srgbClr val="${palette.textColor}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>•  ${escapeXml(bullet)}</a:t></a:r></a:p>`
    );
  }

  const bodyXml = contentParas.length > 0 ? contentParas.join("") : "<a:p/>";
  const titleY = isTitleSlide ? 2100000 : 520000;
  const titleCy = isTitleSlide ? 1300000 : 950000;
  const bodyY = isTitleSlide ? 3550000 : 1650000;
  const bodyCy = isTitleSlide ? 1800000 : 4550000;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${palette.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Accent Bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="180000"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="${palette.accent}"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Title"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="720000" y="${titleY}"/><a:ext cx="10752000" cy="${titleCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${titleLines}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="Content"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="720000" y="${bodyY}"/><a:ext cx="10752000" cy="${bodyCy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr wrap="square"${columns}/><a:lstStyle/>${bodyXml}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="5" name="SlideNumber"/><p:cNvSpPr txBox="1"/><p:nvPr><p:ph type="sldNum" idx="2"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="10600000" y="6320000"/><a:ext cx="1000000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200"><a:solidFill><a:srgbClr val="${palette.mutedColor}"/></a:solidFill></a:rPr><a:t>${index + 1} / ${total}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;
}

export async function buildPptxBufferFromSlides(
  slides: SlideDefinition[],
  theme: DeckTheme = "corporate"
): Promise<Buffer> {
  const safeSlides =
    slides.length > 0 ? slides.slice(0, 60) : [{ title: "Presentation", layout: "title" as const }];
  const palette = DECK_THEMES[theme] ?? DECK_THEMES.corporate;
  const zip = new JSZip();

  const slideOverrides = safeSlides
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join("");
  const notesOverrides = safeSlides
    .map((s, i) =>
      s.notes
        ? `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`
        : ""
    )
    .join("");

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
  ${notesOverrides}
</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const sldIdLst = safeSlides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join("");
  zip.file(
    "ppt/presentation.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presRels = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...safeSlides.map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    ),
  ].join("");
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels}</Relationships>`
  );

  zip.file(
    "ppt/slideMasters/slideMaster1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    "ppt/slideLayouts/slideLayout1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  );

  zip.file(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  // PowerPoint requires at least three entries in each DrawingML style list.
  const themeFill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  zip.file(
    "ppt/theme/theme1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PageWise">
  <a:themeElements>
    <a:clrScheme name="PageWise">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="${palette.accent}"/></a:accent1><a:accent2><a:srgbClr val="10B981"/></a:accent2>
      <a:accent3><a:srgbClr val="F59E0B"/></a:accent3><a:accent4><a:srgbClr val="8B5CF6"/></a:accent4>
      <a:accent5><a:srgbClr val="EC4899"/></a:accent5><a:accent6><a:srgbClr val="06B6D4"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="PageWise"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="PageWise">
      <a:fillStyleLst>${themeFill.repeat(3)}</a:fillStyleLst>
      <a:lnStyleLst>${[9525,19050,28575].map(w=>'<a:ln w="'+w+'">'+themeFill+'</a:ln>').join("")}</a:lnStyleLst>
      <a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst>
      <a:bgFillStyleLst>${themeFill.repeat(3)}</a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  safeSlides.forEach((slide, i) => {
    const idx = i + 1;
    zip.file(`ppt/slides/slide${idx}.xml`, buildSlideXml(slide, i, safeSlides.length, palette));
    const rels = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`,
    ];
    if (slide.notes?.trim()) {
      rels.push(
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${idx}.xml"/>`
      );
      zip.file(
        `ppt/notesSlides/notesSlide${idx}.xml`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
    <p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeXml(slide.notes.trim())}</a:t></a:r></a:p></p:txBody></p:sp>
  </p:spTree></p:cSld>
</p:notes>`
      );
    }
    zip.file(
      `ppt/slides/_rels/slide${idx}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`
    );
  });

  return zip.generateAsync({ type: "nodebuffer" });
}
