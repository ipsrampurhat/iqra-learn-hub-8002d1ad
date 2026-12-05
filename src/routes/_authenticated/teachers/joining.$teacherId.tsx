import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { pageHead } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Letterhead } from "@/components/print/Letterhead";
import { settingsQuery, teacherQuery } from "@/lib/queries";
import { inr, shortDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/teachers/joining/$teacherId")({
  head: () => pageHead("Staff joining letter", "Staff joining letter for IQRA Public Mission academic support centre."),
  component: JoiningLetterPage,
});

function JoiningLetterPage() {
  const { teacherId } = Route.useParams();
  const teacher = useQuery(teacherQuery(teacherId));
  const settings = useQuery(settingsQuery());
  const org = settings.data?.org_name ?? "IQRA Public Mission";

  if (teacher.isPending) {
    return (
      <AppShell>
        <Skeleton className="h-96" />
      </AppShell>
    );
  }
  const t = teacher.data;
  if (!t) {
    return (
      <AppShell>
        <PageHeader title="Staff member not found" />
      </AppShell>
    );
  }

  const today = shortDate(new Date());
  const terms: [string, string][] = [
    ["Designation", t.designation ?? "Teacher"],
    ["Subject", [t.subject, t.specialization].filter(Boolean).join(" · ") || "—"],
    ["Date of joining", t.joining_date ? shortDate(t.joining_date) : "—"],
    ["Employment type", t.employment_status.replace(/_/g, " ")],
    ["Duty time", t.duty_time ?? "—"],
    ["Working days", t.working_days ?? "—"],
    ["Monthly salary", inr(t.monthly_salary)],
    ["Salary paid on", t.salary_pay_day ? `Day ${t.salary_pay_day} of each month` : "—"],
  ];

  return (
    <AppShell>
      <PageHeader
        eyebrow="Staff documents"
        title="Joining letter"
        description={`For ${t.full_name} (${t.teacher_code}).`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print letter
            </Button>
            <Button asChild variant="ghost">
              <Link to="/teachers/$teacherId" params={{ teacherId }}>
                <ArrowLeft className="mr-2 size-4" /> Back
              </Link>
            </Button>
          </>
        }
      />

      <div id="print-surface" className="mx-auto max-w-[210mm] bg-card p-10 text-foreground shadow-sm">
        <Letterhead title="Appointment & Joining Letter" />
        <div className="mt-6 flex justify-between text-sm">
          <p>Ref: {t.teacher_code}</p>
          <p>Date: {today}</p>
        </div>
        <div className="mt-6 space-y-1 text-sm">
          <p>To,</p>
          <p className="font-semibold">{t.full_name}</p>
          {t.parent_name && <p>C/o {t.parent_name}</p>}
          {t.address && <p className="whitespace-pre-line">{t.address}</p>}
          {t.mobile && <p>Mobile: {t.mobile}</p>}
        </div>
        <p className="mt-6 text-sm font-semibold">Subject: Appointment as {t.designation ?? "Teacher"}</p>
        <div className="mt-4 space-y-3 text-sm leading-relaxed">
          <p>Dear {t.full_name},</p>
          <p>
            We are pleased to welcome you to {org}. With reference to your application and the
            interview held, you are appointed on the following terms:
          </p>
        </div>
        <table className="mt-4 w-full border border-foreground/60 text-sm">
          <tbody>
            {terms.map(([k, v]) => (
              <tr key={k} className="border-b border-foreground/30">
                <td className="w-48 border-r border-foreground/30 px-3 py-1.5 font-semibold">{k}</td>
                <td className="px-3 py-1.5 capitalize">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>You will follow the rules, timings and discipline policy of the institution.</li>
          <li>You will take care of the safety and wellbeing of students during duty hours.</li>
          <li>Any notice period and other employment terms will follow the separate agreement signed with the institution.</li>
          <li>Please bring copies of your ID proof and qualification certificates on joining.</li>
        </ol>
        <p className="mt-5 text-sm">
          Kindly sign a copy of this letter as acceptance of the above terms.
        </p>
        <div className="mt-16 grid grid-cols-2 gap-10 text-sm">
          <div className="self-end border-t border-foreground pt-1">Signature of staff member</div>
          <AuthorisedSignature label={`Authorised signatory, ${org}`} className="text-sm" />
        </div>
      </div>
    </AppShell>
  );
}
