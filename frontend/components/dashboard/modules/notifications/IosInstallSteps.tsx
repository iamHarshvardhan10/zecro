import { Share, SquarePlus } from "lucide-react";

/** How to get notifications on an iPhone or iPad, where Apple allows them only from the Home Screen. */
export function IosInstallSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-4">
      <li>
        Tap Share <Share className="inline size-3.5 align-text-bottom" aria-hidden /> in Safari
      </li>
      <li>
        Choose “Add to Home Screen” <SquarePlus className="inline size-3.5 align-text-bottom" aria-hidden />
      </li>
      <li>Open Zecroo from the new icon, sign in and tap “Turn on”</li>
    </ol>
  );
}
