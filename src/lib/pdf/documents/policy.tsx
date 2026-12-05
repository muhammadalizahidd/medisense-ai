import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { audienceLabels, type PolicyVersionDto } from "@/lib/ask/policies";
import { Callout, Doc, DocPage, MetaGrid, TitleBlock, space } from "../components";
import { pdfColour as c, pdfSize as size } from "../theme";

const s = StyleSheet.create({
  h1: { fontSize: size.section + 2, fontWeight: 600, marginTop: space.md, marginBottom: space.xs },
  h2: { fontSize: size.section, fontWeight: 600, marginTop: space.md, marginBottom: space.xs },
  h3: { fontSize: size.body + 1, fontWeight: 600, marginTop: space.sm, marginBottom: 2 },
  para: { fontSize: size.body, lineHeight: 1.5, marginBottom: space.sm },
  bullet: { flexDirection: "row", marginBottom: 3, paddingLeft: 6 },
  dot: { width: 10, fontSize: size.body, color: c.ink500 },
  bulletText: { flex: 1, fontSize: size.body, lineHeight: 1.45 },
});

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));

/** The body as written in the library: "#" lines are headings, "-" or "*" lines are bullets. */
function Body({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <View>
      {blocks.map((b, i) => {
        const block = b.trim();
        if (!block) return null;
        const h = /^(#{1,3})\s+(.+)$/.exec(block);
        if (h && !block.includes("\n"))
          return (
            <Text
              key={i}
              style={h[1]?.length === 1 ? s.h1 : h[1]?.length === 2 ? s.h2 : s.h3}
              minPresenceAhead={40}
            >
              {h[2]}
            </Text>
          );
        const lines = block.split("\n");
        if (lines.every((l) => /^\s*[-*•]\s+/.test(l)))
          return (
            <View key={i} style={{ marginBottom: space.sm }}>
              {lines.map((l, j) => (
                <View key={j} style={s.bullet} wrap={false}>
                  <Text style={s.dot}>•</Text>
                  <Text style={s.bulletText}>{l.replace(/^\s*[-*•]\s+/, "")}</Text>
                </View>
              ))}
            </View>
          );
        return (
          <Text key={i} style={s.para}>
            {block}
          </Text>
        );
      })}
    </View>
  );
}

/** One policy version as a document, with its status, audience and approval on the front. */
export function PolicyDocument({ v }: { v: PolicyVersionDto }) {
  // The title is printed once above, so a leading heading that repeats it is dropped.
  const first = /^#\s+(.+)\n+/.exec(v.body);
  const body =
    first && first[1]?.trim().toLowerCase() === v.title.trim().toLowerCase()
      ? v.body.slice(first[0].length)
      : v.body;
  return (
    <Doc title={`${v.title} · v${v.version}`} author="Medisense">
      <DocPage
        kind="Policy"
        footer={`${v.title} · version ${v.version} · Medisense policy library`}
      >
        <TitleBlock title={v.title} subtitle={`${v.category} · version ${v.version}`} />
        <MetaGrid
          items={[
            ["For", v.audience.map((a) => audienceLabels[a]).join(", ")],
            [
              "In effect",
              `${day(v.effectiveFrom)}${v.effectiveTo ? ` to ${day(v.effectiveTo)}` : " onwards"}`,
            ],
            ["Added by", `${v.createdBy}, ${day(v.createdAt)}`],
            ["Approved", v.approvedBy ? `${v.approvedBy}, ${day(v.approvedAt ?? "")}` : "Not yet"],
          ]}
        />
        {v.status !== "approved" && (
          <Callout
            tone="watch"
            title={
              v.status === "draft"
                ? "Draft, not approved"
                : v.status === "retired"
                  ? "Retired"
                  : "Superseded"
            }
          >
            {v.status === "draft"
              ? "This version hasn't been approved and isn't in use yet."
              : "This version is no longer in use. Check the policy library for the current version."}
          </Callout>
        )}
        <Body text={body} />
      </DocPage>
    </Doc>
  );
}
