import path from "path";
import PDFDocument from "pdfkit";

// Turns the rows of a report into a PDF. It takes the same lines as the CSV does:
// the first line is the column headings, the rows follow, and after an empty line
// come the summary figures ("Total approved (NGN)", 4500 …).

type Cell = string | number | null;

export interface PdfInput {
  title: string;
  subtitle?: string; // the filters in use
  lines: Cell[][];
  columns?: string[]; // only these columns, by heading — for wide reports
  generatedBy: string;
}

export const PDF_ROW_LIMIT = 5000;

const FONT_DIR = path.dirname(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf"));
const REGULAR = path.join(FONT_DIR, "DejaVuSans.ttf");
const BOLD = path.join(FONT_DIR, "DejaVuSans-Bold.ttf");

const INK = "#2E324D";
const ACCENT = "#A8D235";
const MARGIN = 28;
const FONT_SIZE = 7;
const PAD = 3.5;
const MAX_CHARS = 260;

const isMoney = (heading: string) => /\(NGN\)/i.test(heading);
const show = (value: Cell, heading: string): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return isMoney(heading) ? value.toLocaleString("en-NG") : String(value);
  const text = String(value);
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text;
};

export function renderPdf(input: PdfInput): Promise<Buffer> {
  const [heading = [], ...rest] = input.lines;
  const split = rest.findIndex((l) => l.length === 0);
  const body = split === -1 ? rest : rest.slice(0, split);
  const summary = split === -1 ? [] : rest.slice(split + 1);

  // Only the chosen columns, in the order the report has them.
  const keep = heading.map((h, i) => i).filter((i) => !input.columns || input.columns.includes(String(heading[i])));
  const head = keep.map((i) => String(heading[i] ?? ""));
  const hasTotal = body.length > 1 && String(body[body.length - 1][0]) === "Total";
  const rows = body.map((r) => keep.map((i, k) => show(r[i] ?? null, head[k])));
  const records = hasTotal ? rows.length - 1 : rows.length;
  const numeric = keep.map((i) => body.length > 0 && body.every((r) => r[i] === null || r[i] === undefined || r[i] === "" || typeof r[i] === "number"));

  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: MARGIN,
    bufferPages: true,
    info: { Title: input.title, Author: "AL-IHSAN Health Services", Creator: "AL-IHSAN operations console" },
  });
  doc.registerFont("Body", REGULAR);
  doc.registerFont("Bold", BOLD);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const avail = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - MARGIN - 16; // room for the footer

  // ---- column widths: what the content needs, never narrower than its longest word, then scaled to fill the page
  const widest = (text: string) => Math.max(0, ...text.split("\n").map((l) => doc.widthOfString(l)));
  const longestWord = (text: string) => Math.max(0, ...text.split(/\s+/).map((w) => doc.widthOfString(w)));
  doc.font("Bold").fontSize(FONT_SIZE);
  const natural = head.map((h) => Math.min(170, widest(h) + PAD * 2));
  const floor = head.map((h) => Math.min(90, longestWord(h) + PAD * 2 + 1));
  doc.font("Body").fontSize(FONT_SIZE);
  rows.slice(0, 300).forEach((r) =>
    r.forEach((cell, c) => {
      natural[c] = Math.max(natural[c], Math.min(170, widest(cell) + PAD * 2));
      floor[c] = Math.max(floor[c], Math.min(90, longestWord(cell) + PAD * 2 + 1));
    }),
  );
  const scale = Math.min(1.5, avail / (natural.reduce((a, b) => a + b, 0) || 1));
  let widths = natural.map((w, c) => Math.max(floor[c], w * scale));
  const excess = widths.reduce((a, b) => a + b, 0) - avail;
  if (excess > 0) {
    const room = widths.reduce((a, w, c) => a + (w - floor[c]), 0);
    // Take the excess from the columns that have room; if even that isn't enough, squeeze them all.
    widths = room >= excess ? widths.map((w, c) => w - ((w - floor[c]) / room) * excess) : widths.map((w) => (w * avail) / (excess + avail));
  }
  const tableWidth = widths.reduce((a, b) => a + b, 0);
  const xOf = (c: number) => MARGIN + widths.slice(0, c).reduce((a, b) => a + b, 0);

  // ---- page furniture
  const brand = () => {
    doc.font("Bold").fontSize(7).fillColor(INK).text("AL-IHSAN HEALTH SERVICES", MARGIN, MARGIN, { lineBreak: false });
    doc.rect(MARGIN, MARGIN + 10, 22, 2).fill(ACCENT);
  };
  const titleBlock = () => {
    brand();
    doc.font("Bold").fontSize(15).fillColor(INK).text(input.title, MARGIN, MARGIN + 18, { width: avail });
    if (input.subtitle) doc.font("Body").fontSize(8).fillColor("#666").text(input.subtitle, MARGIN, doc.y + 1, { width: avail });
    doc.font("Body").fontSize(8).fillColor("#666").text(`${records} ${records === 1 ? "row" : "rows"}`, MARGIN, doc.y + 1, { width: avail });
    doc.y += 6;
  };
  const continuation = () => {
    brand();
    doc.font("Body").fontSize(8).fillColor("#666").text(input.title, MARGIN + 140, MARGIN, { lineBreak: false });
    doc.y = MARGIN + 18;
  };
  const tableHead = () => {
    const y = doc.y;
    doc.font("Bold").fontSize(FONT_SIZE);
    const h = Math.max(...head.map((t, c) => doc.heightOfString(t, { width: widths[c] - PAD * 2 }))) + PAD * 2;
    doc.rect(MARGIN, y, tableWidth, h).fill(INK);
    head.forEach((t, c) =>
      doc.fillColor("#fff").text(t, xOf(c) + PAD, y + PAD, { width: widths[c] - PAD * 2, align: numeric[c] ? "right" : "left" }),
    );
    doc.y = y + h;
  };
  const newPage = () => {
    doc.addPage();
    continuation();
    tableHead();
  };

  titleBlock();
  if (rows.length === 0) {
    doc.font("Body").fontSize(10).fillColor("#666").text("No records match.", MARGIN, doc.y + 12);
  } else {
    tableHead();
    doc.font("Body").fontSize(FONT_SIZE);
    rows.forEach((row, n) => {
      const isTotal = hasTotal && n === rows.length - 1;
      doc.font(isTotal ? "Bold" : "Body").fontSize(FONT_SIZE);
      const h = Math.max(...row.map((t, c) => doc.heightOfString(t, { width: widths[c] - PAD * 2 }))) + PAD * 2;
      if (doc.y + h > bottom()) newPage();
      const y = doc.y;
      if (isTotal) doc.rect(MARGIN, y, tableWidth, h).fill("#E4E8D6");
      else if (n % 2 === 1) doc.rect(MARGIN, y, tableWidth, h).fill("#F3F4F7");
      row.forEach((t, c) =>
        doc.fillColor("#222").text(t, xOf(c) + PAD, y + PAD, { width: widths[c] - PAD * 2, align: numeric[c] ? "right" : "left" }),
      );
      doc.moveTo(MARGIN, y + h).lineTo(MARGIN + tableWidth, y + h).lineWidth(0.3).strokeColor("#D5D8E0").stroke();
      doc.y = y + h;
    });
  }

  // ---- the totals under the table
  if (summary.length) {
    if (doc.y + 14 * summary.length + 16 > bottom()) {
      doc.addPage();
      continuation();
    }
    doc.y += 10;
    summary.forEach((line) => {
      if (line.length === 0) return;
      const label = String(line[0] ?? "");
      const value = line.length > 1 ? show(line[1], label) : "";
      const y = doc.y;
      doc.font("Bold").fontSize(9).fillColor(INK).text(label, MARGIN, y, { width: 190, lineBreak: false });
      if (line.length > 1) doc.font("Body").text(value, MARGIN + 200, y, { width: 150, lineBreak: false });
      doc.y = y + 13;
    });
  }

  // ---- footer on every page
  const range = doc.bufferedPageRange();
  const when = new Date().toISOString().slice(0, 16).replace("T", " ");
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const saved = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // let the footer sit inside the bottom margin without starting a new page
    doc.font("Body").fontSize(7).fillColor("#888");
    doc.text(`Generated ${when} UTC by ${input.generatedBy}`, MARGIN, doc.page.height - MARGIN - 4, { lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, doc.page.width - MARGIN - 80, doc.page.height - MARGIN - 4, { width: 80, align: "right", lineBreak: false });
    doc.page.margins.bottom = saved;
  }

  doc.end();
  return finished;
}
