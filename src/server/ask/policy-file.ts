import "server-only";
import { inflateRawSync } from "node:zlib";
import { extractText, getDocumentProxy } from "unpdf";
import { UserFacingError } from "../http";

/*
 * Reads an uploaded policy into plain text for the policy form. Headings become "# " lines so
 * the library splits the policy into the same sections Ask Medisense cites. Nothing is stored
 * here: the text goes back to the form for the person to check before saving a draft.
 */

export const POLICY_FILE_MAX = 10 * 1024 * 1024;

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** One file out of a zip (a .docx is a zip), found through the central directory. */
function unzipEntry(buf: Buffer, name: string): Buffer | null {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return null;
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  for (let n = 0; n < count && at + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const entry = buf.toString("utf8", at + 46, at + 46 + nameLen);
    if (entry === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      return null;
    }
    at += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function docxText(buf: Buffer) {
  const xml = unzipEntry(buf, "word/document.xml")?.toString("utf8");
  if (!xml) throw new UserFacingError("That Word file couldn't be read. Try saving it again.", 400);
  const paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  return paras
    .map((p) => {
      const text = decode(
        (p.match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) ?? [])
          .map((t) =>
            t === "<w:tab/>" ? "\t" : t === "<w:br/>" ? "\n" : t.replace(/<[^>]+>/g, ""),
          )
          .join(""),
      ).trim();
      if (!text) return "";
      const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] ?? "";
      const level = /^(?:Heading|Title)(\d?)$/i.exec(style);
      if (level) return `${"#".repeat(Math.min(3, Number(level[1] || 1)))} ${text}`;
      if (/<w:numPr>/.test(p)) return `- ${text}`;
      return text;
    })
    .filter(Boolean)
    .join("\n\n");
}

async function pdfText(buf: Buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: false });
  return (Array.isArray(text) ? text : [text])
    .join("\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** The policy's text and a title guessed from its first heading or the file name. */
export async function readPolicyFile(file: File) {
  if (file.size > POLICY_FILE_MAX) throw new UserFacingError("Files up to 10 MB.", 400);
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  let text: string;
  if (name.endsWith(".pdf")) text = await pdfText(buf);
  else if (name.endsWith(".docx")) text = docxText(buf);
  else if (/\.(txt|md|markdown)$/.test(name)) text = buf.toString("utf8");
  else throw new UserFacingError("Upload a PDF, Word (.docx), or text file.", 400);
  text = text.replace(/\r\n?/g, "\n").trim();
  if (text.length < 20)
    throw new UserFacingError(
      "No text was found in that file. A scanned PDF has no text to read; paste the policy instead.",
      400,
    );
  const firstLine = text.split("\n", 1)[0]?.trim() ?? "";
  const heading =
    /^#{1,3}\s+(.+)$/m.exec(text)?.[1]?.trim() ??
    (firstLine.length >= 4 && firstLine.length <= 80 && !/[.:;,]$/.test(firstLine)
      ? firstLine
      : undefined);
  const fromName = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return {
    text: text.slice(0, 60000),
    title: (heading ?? fromName).slice(0, 120),
    truncated: text.length > 60000,
  };
}
