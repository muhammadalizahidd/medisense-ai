import { StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  reviewSectionKeys,
  reviewSectionLabels,
  type ReviewVersionDto,
} from "@/lib/ask/patient-review";
import { Callout, Doc, DocPage, MetaGrid, Section, TitleBlock, space } from "../components";
import { pdfColour as c, pdfSize as size } from "../theme";

const s = StyleSheet.create({
  para: { fontSize: size.body, lineHeight: 1.5, marginBottom: space.sm },
  item: { marginBottom: 6 },
  label: { fontSize: size.small, fontWeight: 600 },
  meta: { fontSize: size.tiny, color: c.ink500, lineHeight: 1.35 },
  signed: {
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: c.ink500,
  },
  signName: { fontSize: size.section, fontWeight: 600 },
});

const stamp = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Brisbane",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/**
 * A progress review as signed (or as a draft, clearly marked). The evidence it was written from is
 * listed at the end with the same IDs the text cites, so a reader can check every statement.
 */
export function PatientReviewDocument({ v }: { v: ReviewVersionDto }) {
  const e = v.evidence;
  return (
    <Doc title={`Progress review · ${e.patient.name}`} author="Medisense">
      <DocPage
        kind={
          v.status === "signed"
            ? "Progress review"
            : v.status === "draft"
              ? "Draft review"
              : "Superseded review"
        }
        footer={`${e.patient.name} · ${e.patient.mrn} · version ${v.version} · confidential clinical record`}
      >
        <TitleBlock
          title={`Progress review: ${e.patient.name}`}
          subtitle={`${e.service.support} · ${e.period.from} to ${e.period.to}`}
        />
        <MetaGrid
          items={[
            ["MRN", e.patient.mrn || "Not recorded"],
            ["Age", e.patient.age ?? "Not recorded"],
            ["Therapist", e.service.therapist],
            ["Version", `${v.version}${v.amendReason ? ` (amended: ${v.amendReason})` : ""}`],
          ]}
        />
        {v.status !== "signed" && (
          <Callout tone="watch" title={v.status === "draft" ? "Draft, not signed" : "Superseded"}>
            {v.status === "draft"
              ? "This review hasn't been signed by the treating therapist and isn't part of the clinical record yet."
              : "A later signed version replaces this one."}
          </Callout>
        )}
        {reviewSectionKeys.map((k) => (
          <Section key={k} title={reviewSectionLabels[k]}>
            {(v.sections[k] || "Not written.").split(/\n{2,}/).map((p, i) => (
              <Text key={i} style={s.para}>
                {p}
              </Text>
            ))}
          </Section>
        ))}
        {v.goalSuggestions.length > 0 && (
          <Section title="Suggested goal changes (not applied)">
            {v.goalSuggestions.map((g) => (
              <View key={g.goalId} style={s.item} wrap={false}>
                <Text style={s.label}>{g.goal}</Text>
                <Text style={s.meta}>{g.suggestion}</Text>
              </View>
            ))}
          </Section>
        )}
        {v.signed && (
          <View style={s.signed} wrap={false}>
            <Text style={s.signName}>{v.signed.byName}</Text>
            <Text style={s.meta}>Signed {stamp(v.signed.at)} · treating therapist</Text>
          </View>
        )}
        <Section title="Evidence used">
          {e.items.map((i) => (
            <View key={i.id} style={s.item} wrap={false}>
              <Text style={s.label}>
                [{i.id}] {i.label}
                {i.date ? ` · ${i.date}` : ""}
              </Text>
              <Text style={s.meta}>{i.text.slice(0, 500)}</Text>
            </View>
          ))}
          {e.gaps.length > 0 && (
            <Callout tone="note" title="Not in the evidence">
              {e.gaps.join(" ")}
            </Callout>
          )}
          <Text style={s.meta}>
            {`Evidence assembled ${stamp(e.builtAt)} from signed Medisense records.${v.aiDrafted ? " First draft written with AI from this evidence; reviewed, edited and signed by the therapist." : ""}`}
          </Text>
        </Section>
      </DocPage>
    </Doc>
  );
}
