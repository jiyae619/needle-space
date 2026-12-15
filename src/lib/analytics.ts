"use client";

// Product analytics (PostHog, free tier). Off unless NEXT_PUBLIC_POSTHOG_KEY is
// set, so local dev and tests send nothing.
//
// Cookieless: no cookies or local storage, so no cookie banner. PostHog counts
// a visitor by a daily hash on its side. This needs "Cookieless server hash
// mode" switched on in the PostHog project settings, or every event is dropped.
//
// No email or account id is ever sent: events carry cafe ids and counts only.
import posthog from "posthog-js";

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

let started = false;

export function startAnalytics() {
  if (started || !KEY || typeof window === "undefined") return;
  started = true;
  posthog.init(KEY, {
    api_host: HOST,
    defaults: "2025-05-24",          // pageviews on every in-app navigation too
    cookieless_mode: "always",
    person_profiles: "never",
    autocapture: true,               // catches "Directions ↗" taps without extra code
    disable_session_recording: true,
  });
}

export type AnalyticsEvent =
  | "cafe_saved"
  | "cafe_unsaved"
  | "signin_prompt_shown"
  | "signin_prompt_dismissed"
  | "signin_clicked"
  | "signed_in"
  | "signed_out";

export function track(event: AnalyticsEvent, props?: Record<string, string | number | boolean>) {
  if (!started) return;
  posthog.capture(event, props);
}
