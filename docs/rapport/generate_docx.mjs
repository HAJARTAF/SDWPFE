/**
 * Build RAPPORT_SDW.docx from RAPPORT_SDW.md
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { marked } from "marked";
import HTMLtoDOCX from "html-to-docx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mdPath = path.join(__dirname, "RAPPORT_SDW.md");
const outPath = path.join(__dirname, "RAPPORT_SDW.docx");

if (!fs.existsSync(mdPath)) {
  console.error("Run node sync_rapport.mjs first to create RAPPORT_SDW.md");
  process.exit(1);
}

const md = fs.readFileSync(mdPath, "utf8");
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${marked.parse(md)}</body></html>`;

const buffer = await HTMLtoDOCX(html, null, {
  table: { row: { cantSplit: true } },
  footer: true,
  pageNumber: true,
  font: "Calibri",
  fontSize: 22,
  margins: {
    top: 1440,
    right: 1440,
    bottom: 1440,
    left: 1440,
  },
});

try {
  fs.writeFileSync(outPath, buffer);
  console.log("Wrote", outPath);
} catch (err) {
  if (err.code === "EBUSY") {
    const alt = path.join(__dirname, "RAPPORT_SDW.generated.docx");
    fs.writeFileSync(alt, buffer);
    console.warn("RAPPORT_SDW.docx is open — wrote", alt, "instead. Close the file and re-run build:docx.");
  } else {
    throw err;
  }
}
