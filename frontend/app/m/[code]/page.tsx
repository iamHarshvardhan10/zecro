import type { Metadata } from "next";
import { Suspense } from "react";

import { MeetRoom } from "@/components/meet/MeetRoom";

// The meeting link clients and the team open. Nothing here names the software behind it: the page
// shows the organization's name (set by MeetRoom once the meeting loads).
const CAMERA_ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#1a73e8"/><path d="M6 8.5A1.5 1.5 0 0 1 7.5 7h6A1.5 1.5 0 0 1 15 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 6 15.5zM15 11l3-2v6l-3-2z" fill="#fff"/></svg>',
  );

export const metadata: Metadata = {
  title: { absolute: "Meeting" },
  description: "Video meeting",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  icons: { icon: CAMERA_ICON },
};

export default function MeetingPage() {
  return (
    <Suspense>
      <MeetRoom />
    </Suspense>
  );
}
