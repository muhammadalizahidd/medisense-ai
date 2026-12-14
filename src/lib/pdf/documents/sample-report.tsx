import { Document, Image, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { SampleReportContent } from "@/data/sample-report";
import type { ClinicalPaper, PaperSection } from "@/lib/live/report-paper";
import { PDF_LOGO_PNG } from "../logo-full";
import { pdfColour as c } from "../theme";

/*
 * The report in the sample report's printed layout, matching the screen line for line. It uses
 * Helvetica, which has a true italic built in (the platform's Inter is registered without one), so
 * the standing paragraphs print as italics, as they do in the template. What the record and the
 * therapist filled in is bold.
 */
const SANS = "Helvetica";
const ITALIC = "Helvetica-Oblique";
const BOLD = "Helvetica-Bold";
const BOLD_ITALIC = "Helvetica-BoldOblique";
const LINE = c.ink900;
const SIDE = 56;
/** A4 less these pages' side margins, which are wider than the other documents'. */
export const PAPER_TABLE_WIDTH = 595.28 - SIDE * 2;

export const paperStyles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: SIDE,
    fontFamily: SANS,
    fontSize: 10,
    color: c.ink900,
    lineHeight: 1.45,
  },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  address: { fontSize: 11, textAlign: "right", lineHeight: 1.3 },
  link: { fontSize: 11, color: c.accent, textDecoration: "underline" },
  heading: {
    marginTop: 14,
    paddingBottom: 3,
    borderBottomWidth: 1.6,
    borderBottomColor: LINE,
    fontFamily: BOLD,
    fontSize: 12.5,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    lineHeight: 1.35,
  },
  table: { marginTop: 22, borderTopWidth: 0.7, borderLeftWidth: 0.7, borderColor: LINE },
  row: { flexDirection: "row" },
  cell: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRightWidth: 0.7,
    borderBottomWidth: 0.7,
    borderColor: LINE,
    fontSize: 9.5,
    minHeight: 15,
  },
  value: { fontFamily: BOLD },
  para: { marginTop: 12, fontFamily: ITALIC, fontSize: 9.5 },
  body: { marginTop: 8, fontFamily: BOLD, fontSize: 9.5 },
  note: { marginTop: 12, color: c.over, fontSize: 9.5 },
  noteTitle: { fontFamily: BOLD_ITALIC, textDecoration: "underline" },
  sectionTitle: {
    marginTop: 22,
    paddingVertical: 2,
    borderWidth: 0.7,
    borderColor: LINE,
    backgroundColor: c.mintSoft,
    fontFamily: BOLD,
    fontSize: 10.5,
    textAlign: "center",
    letterSpacing: 0.6,
  },
  bullets: { marginTop: 2, marginLeft: 46, color: c.over, fontSize: 9.5 },
  bullet: { flexDirection: "row", gap: 8 },
  footerLeft: { position: "absolute", bottom: 24, left: 56, fontSize: 8, color: c.ink500 },
});
const s = paperStyles;

/**
 * One report in the paper layout: header, details table, the standing paragraphs, then each
 * section. `tables` adds a table under a section; `children` comes after the last section.
 */
export function PaperDocument({
  title,
  author,
  footer,
  sample,
  values = {},
  prompting,
  sections,
  tables = {},
  children,
}: {
  title: string;
  author: string;
  footer?: string;
  sample: SampleReportContent;
  values?: Record<string, string>;
  prompting: boolean;
  sections: PaperSection[];
  tables?: Partial<Record<string, ReactNode>>;
  children?: ReactNode;
}) {
  return (
    <Document title={title} author={author}>
      <Page size="A4" style={s.page}>
        <View style={s.top}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
          <Image src={PDF_LOGO_PNG} style={{ width: 92, height: 61 }} />
          <View>
            {sample.address.map((line) => (
              <Text key={line} style={s.address}>
                {line}
              </Text>
            ))}
            <Link src={sample.website.href} style={[s.address, s.link]}>
              {sample.website.label}
            </Link>
          </View>
        </View>

        <View style={s.heading}>
          {sample.heading.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </View>

        <View style={s.table}>
          {sample.details.map(([left, right]) => (
            <View key={left} style={s.row} wrap={false}>
              <Text style={[s.cell, { width: "20%" }]}>{left}</Text>
              <Text style={[s.cell, s.value, { width: "30%" }]}>{values[left] ?? ""}</Text>
              <Text style={[s.cell, { width: "20%" }]}>{right}</Text>
              <Text style={[s.cell, s.value, { width: "30%" }]}>{values[right] ?? ""}</Text>
            </View>
          ))}
        </View>

        {sample.intro.map((p) => (
          <Text key={p.slice(0, 24)} style={s.para}>
            {p}
          </Text>
        ))}

        {prompting && (
          <View style={s.note}>
            <Text style={s.noteTitle}>{sample.note.title}</Text>
            <Text>{sample.note.body}</Text>
          </View>
        )}

        {sections.map((section) => (
          <View key={section.key}>
            {/* An empty marker first, so react-pdf can move the heading to the next page. */}
            <View />
            <Text style={s.sectionTitle} minPresenceAhead={100} wrap={false}>
              {section.heading}
            </Text>
            {section.intro && <Text style={s.para}>{section.intro}</Text>}
            {section.body && <Text style={s.body}>{section.body}</Text>}
            {tables[section.key] && <View style={{ marginTop: 8 }}>{tables[section.key]}</View>}
            {section.prompts.length > 0 && (
              <View style={s.bullets}>
                {section.prompts.map((item) => (
                  <View key={item} style={s.bullet} wrap={false}>
                    <Text>•</Text>
                    <Text style={{ flex: 1 }}>{item}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}

        {children}

        {footer && (
          <Text style={s.footerLeft} fixed>
            {footer}
          </Text>
        )}
      </Page>
    </Document>
  );
}

/** The numbered report built from measured results, matching the screen. */
export function ClinicalPaperDocument({
  title,
  author,
  footer,
  sections,
  clinical,
  tables = {},
  children,
  appendix,
}: {
  title: string;
  author: string;
  footer: string;
  sections: PaperSection[];
  clinical: ClinicalPaper;
  tables?: Partial<Record<string, ReactNode>>;
  children?: ReactNode;
  /** Extra tables after the signature. */
  appendix?: ReactNode;
}) {
  const label = [s.cell, { width: "16%", fontFamily: BOLD, backgroundColor: c.mintSoft }];
  const value = [s.cell, { width: "34%" }];
  const { signature } = clinical;
  return (
    <Document title={title} author={author}>
      <Page size="A4" style={s.page}>
        <View style={[s.top, { paddingBottom: 12, borderBottomWidth: 1.6, borderColor: LINE }]}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
          <Image src={PDF_LOGO_PNG} style={{ width: 84, height: 56 }} />
          <View>
            {clinical.organisation.map((line) => (
              <Text key={line} style={{ fontSize: 9, textAlign: "right", color: c.ink700 }}>
                {line}
              </Text>
            ))}
          </View>
        </View>
        <Text
          style={{
            marginTop: 12,
            fontFamily: BOLD,
            fontSize: 9,
            textAlign: "center",
            color: c.over,
            letterSpacing: 1.2,
          }}
        >
          CONFIDENTIAL
        </Text>
        <Text
          style={{
            fontFamily: BOLD,
            fontSize: 12,
            textAlign: "center",
            textTransform: "uppercase",
          }}
        >
          {clinical.title}
        </Text>
        <View style={[s.table, { marginTop: 10 }]}>
          {clinical.details.map(([l1, v1, l2, v2]) => (
            <View key={l1} style={s.row} wrap={false}>
              <Text style={label}>{l1}</Text>
              <Text style={value}>{v1}</Text>
              <Text style={label}>{l2}</Text>
              <Text style={value}>{v2}</Text>
            </View>
          ))}
        </View>
        {sections.map((section, i) => (
          <View key={section.key}>
            <View />
            <View
              style={{ marginTop: 14, paddingBottom: 2, borderBottomWidth: 0.8, borderColor: LINE }}
              minPresenceAhead={60}
              wrap={false}
            >
              <Text style={{ fontFamily: BOLD, fontSize: 10.5 }}>
                {i + 1} {section.heading}
              </Text>
            </View>
            {section.body ? (
              <Text style={{ marginTop: 6, fontSize: 9.5 }}>{section.body}</Text>
            ) : (
              !tables[section.key] && (
                <Text style={{ marginTop: 6, fontSize: 9.5, color: c.over }}>Still to write.</Text>
              )
            )}
            {tables[section.key] && <View style={{ marginTop: 6 }}>{tables[section.key]}</View>}
          </View>
        ))}
        {children}
        <View
          style={[s.row, { marginTop: 24, paddingTop: 8, borderTopWidth: 0.8, borderColor: LINE }]}
          wrap={false}
        >
          {[
            [signature.name, signature.role],
            [signature.body, signature.number],
            ["Signed", signature.signed],
          ].map(([term, detail]) => (
            <View key={term} style={{ flex: 1 }}>
              <Text style={{ fontFamily: BOLD, fontSize: 9.5 }}>{term}</Text>
              <Text style={{ fontSize: 9, color: c.ink700 }}>{detail}</Text>
            </View>
          ))}
        </View>
        <Text style={{ marginTop: 10, fontSize: 8, color: c.ink500 }}>{clinical.footnote}</Text>
        {appendix}
        <Text style={s.footerLeft} fixed>
          {footer}
        </Text>
      </Page>
    </Document>
  );
}

/** The blank sample report: each section's paragraph in italics, its prompts in red. */
export function SampleReportDocument({ report: R }: { report: SampleReportContent }) {
  return (
    <PaperDocument
      title={`Sample ${R.therapy.toLowerCase()} assessment report`}
      author="Medisense"
      sample={R}
      prompting
      sections={R.sections.map((x) => ({
        key: x.title,
        heading: x.title,
        intro: x.body,
        body: "",
        prompts: x.prompts,
      }))}
    />
  );
}
