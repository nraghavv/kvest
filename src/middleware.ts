import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Only app and auth routes need a session check; the landing page and assets stay static.
  matcher: [
    "/dashboard/:path*",
    "/questions/:path*",
    "/practice/:path*",
    "/mocks/:path*",
    "/analytics/:path*",
    "/mistakes/:path*",
    "/settings/:path*",
    "/admin/:path*",
    "/onboarding",
    "/login",
    "/signup",
    "/reset-password",
  ],
};
