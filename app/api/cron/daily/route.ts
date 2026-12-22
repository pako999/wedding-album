/**
 * GET /api/cron/daily
 *
 * Single Vercel Cron entrypoint — runs once a day at 08:00 UTC.
 * Invokes every scheduled maintenance job in-process so Neon wakes once
 * instead of ~32 times a day. Individual /api/cron/* routes stay available
 * for a manual recovery run.
 *
 * Guest upload reminders do not need hourly precision: delay 0 is sent on
 * the guest request path, and this job selects every unsent row whose
 * send_at is already due (`send_at <= now`), including overdue reminders.
 */

import { NextRequest, NextResponse } from "next/server";
import { GET as expireAlbums } from "../expire-albums/route";
import { GET as sendReminders } from "../send-reminders/route";
import { GET as affiliateLock } from "../affiliate-lock/route";
import { GET as onboardingNudge } from "../onboarding-nudge/route";
import { GET as guestEmailD3 } from "../guest-email-d3/route";
import { GET as guestEmailD21 } from "../guest-email-d21/route";
import { GET as eventUpgradeReminder } from "../event-upgrade-reminder/route";
import { GET as lifecycleEmails } from "../lifecycle-emails/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type CronHandler = (req: NextRequest) => Promise<Response>;

const JOBS: { name: string; run: CronHandler }[] = [
  { name: "expire-albums", run: expireAlbums },
  { name: "send-reminders", run: sendReminders },
  { name: "affiliate-lock", run: affiliateLock },
  { name: "onboarding-nudge", run: onboardingNudge },
  { name: "guest-email-d3", run: guestEmailD3 },
  { name: "guest-email-d21", run: guestEmailD21 },
  { name: "event-upgrade-reminder", run: eventUpgradeReminder },
  { name: "lifecycle-emails", run: lifecycleEmails },
];

type JobResult = {
  name: string;
  ok: boolean;
  status: number;
  body: unknown;
  error?: string;
};

async function runJob(
  job: { name: string; run: CronHandler },
  authorization: string,
  origin: string,
): Promise<JobResult> {
  try {
    const jobReq = new NextRequest(new URL(`/api/cron/${job.name}`, origin), {
      headers: { authorization },
    });
    const res = await job.run(jobReq);
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      console.error(`[cron:daily] ${job.name} returned ${res.status}`, body);
    }
    return { name: job.name, ok: res.ok, status: res.status, body };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[cron:daily] ${job.name} threw:`, err);
    return { name: job.name, ok: false, status: 500, body: null, error };
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  const authorization = req.headers.get("authorization") ?? "";
  if (authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin = req.nextUrl.origin;
  const jobs: JobResult[] = [];

  for (const job of JOBS) {
    jobs.push(await runJob(job, authorization, origin));
  }

  const failed = jobs.filter((job) => !job.ok).map((job) => job.name);
  const summary = {
    cron: "daily",
    ok: failed.length === 0,
    failed,
    jobs,
  };
  console.log(JSON.stringify(summary));

  return NextResponse.json(summary);
}
