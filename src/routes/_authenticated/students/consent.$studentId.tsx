import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { pageHead } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer, Users, Home, FileText, ShieldCheck, PhoneCall } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FillLine, Letterhead } from "@/components/print/Letterhead";
import { settingsQuery, studentQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/students/consent/$studentId")({
  head: () => pageHead("Guardian consent and undertaking", "Guardian consent and undertaking for IQRA Public Mission academic support centre."),
  component: ConsentPage,
});

function ConsentPage() {
  const { studentId } = Route.useParams();
  const student = useQuery(studentQuery(studentId));
  const settings = useQuery(settingsQuery());
  const org = settings.data?.org_name ?? "IQRA PUBLIC MISSION";

  if (student.isPending) {
    return (
      <AppShell>
        <Skeleton className="h-96" />
      </AppShell>
    );
  }
  const s = student.data;
  const address = s
    ? [s.full_address, s.village, s.post_office, s.police_station, s.district, s.pin_code]
        .filter(Boolean)
        .join(", ")
    : "";

  const points = [
    { icon: Home, text: `I have voluntarily requested residential academic support/study facilities from ${org}.` },
    {
      icon: FileText,
      text: `I understand that, unless separately recognised/affiliated, ${org} is not being represented as the student's official school. The student's official school enrolment will remain with the school declared above.`,
    },
    {
      icon: ShieldCheck,
      text: `I have provided correct information regarding my child and agree to follow the residential rules, safety procedures, discipline policy and fee rules of ${org}.`,
    },
    {
      icon: PhoneCall,
      text: "In case of an emergency, I authorise the institution to contact me and take reasonable immediate steps for the student's safety and medical assistance, subject to applicable law.",
    },
  ];

  return (
    <AppShell>
      <PageHeader
        eyebrow="Student documents"
        title="Guardian consent & undertaking"
        description="Filled in from the student's record. Leave a field blank in the record to write it by hand."
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print letter
            </Button>
            <Button asChild variant="ghost">
              <Link to="/students/$studentId" params={{ studentId }}>
                <ArrowLeft className="mr-2 size-4" /> Back
              </Link>
            </Button>
          </>
        }
      />

      <div
        id="print-surface"
        className="mx-auto max-w-[210mm] border-2 border-dashed border-foreground/70 bg-card p-8 text-foreground"
      >
        <Letterhead
          title="Guardian Consent & Undertaking"
          aside={
            <div className="flex h-24 w-20 items-center justify-center rounded-md border border-foreground/60 text-center text-[0.65rem] font-semibold">
              Guardian Photo Here
            </div>
          }
        />

        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3">
            <Users className="mt-1 size-8 rounded-full border border-foreground p-1.5" />
            <div className="space-y-3">
              <p className="flex items-end gap-2 text-sm">
                <span className="font-semibold">I,</span>
                <span className="min-w-0 flex-1 border-b border-dotted border-foreground/60 pb-0.5">
                  {s?.guardian_name || s?.father_name || "\u00a0"}
                </span>
                <span className="font-semibold">, Parent/guardian of</span>
              </p>
              <FillLine label="" value={s?.full_name} />
              <FillLine label="ADDRESS:" value={address} />
              <p className="text-sm font-semibold">hereby state that my child is officially enrolled in</p>
              <p className="flex items-end gap-2 text-sm">
                <span className="min-w-0 flex-1 border-b border-dotted border-foreground/60 pb-0.5">
                  {s?.govt_school_name || "\u00a0"}
                </span>
                <span className="font-semibold">School.</span>
              </p>
              <FillLine label="STUDENT ID NO:" value={s?.student_code} />
            </div>
          </div>

          {points.map((p) => (
            <div key={p.text} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3">
              <p.icon className="size-8 rounded-full border border-foreground p-1.5" />
              <p className="text-sm font-semibold leading-snug">{p.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-3 border-4 border-double border-foreground/70 p-4">
          <FillLine label="Guardian Name:" value={s?.guardian_name || s?.father_name} />
          <FillLine label="Signature:" />
          <FillLine label="Mobile:" value={s?.guardian_mobile} />
          <FillLine label="Date:" />
        </div>
        <AuthorisedSignature label="For the institution" className="mt-6" />

        <p className="mt-5 text-center font-display text-lg italic">
          Together, let's build a safe, respectful and nurturing environment for every child.
        </p>
      </div>
    </AppShell>
  );
}
