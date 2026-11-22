import { NextResponse } from "next/server";
import { isContentAdmin } from "@/lib/auth";

const CSV = `exam_family,subject_slug,chapter_slug,topic,exams,difficulty,qtype,statement,option_a,option_b,option_c,option_d,correct,numeric_answer,tolerance,solution,marks,negative_marks,source,year,tags,status
jee,physics,mechanics,Kinematics,jee_main;jee_advanced,easy,single,"A body starts from rest with acceleration $2\\ \\text{m/s}^2$. Its speed after $5\\ \\text{s}$ is:",$5$ m/s,$10$ m/s,$15$ m/s,$20$ m/s,B,,,"$v = at = 2 \\times 5 = 10$ m/s",4,1,Your source,,kinematics,draft
jee,mathematics,calculus,Integration,jee_main,medium,numerical,"Evaluate $\\int_0^1 2x\\,dx$.",,,,,,1,0,"$[x^2]_0^1 = 1$",4,1,Your source,,integration,draft
`;

export async function GET() {
  if (!(await isContentAdmin())) return new NextResponse("Forbidden", { status: 403 });
  return new NextResponse(CSV, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="kvest-questions-template.csv"' },
  });
}
