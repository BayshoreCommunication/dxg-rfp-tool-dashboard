import { Lock } from "lucide-react";
import Link from "next/link";
import { LOCKED_FEATURE_COPY, UPGRADE_CONTACT_HREF } from "@/lib/entitlements/entitlements";

// Shown in place of the vendor invitation composer when the organization's plan has no vendor
// responses (2026-12-01): inviting a vendor asks for a response, so the backend refuses it.
export default function VendorInvitationsLocked() {
  const copy = LOCKED_FEATURE_COPY.vendorResponses;
  return (
    <section
      aria-labelledby="vendor-invitations-locked-title"
      data-testid="vendor-invitations-locked"
      className="rounded-2xl border border-slate-200 bg-white px-6 py-8 text-center shadow-sm"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700" aria-hidden="true">
        <Lock size={20} />
      </div>
      <h2 id="vendor-invitations-locked-title" className="mt-3 text-balance text-lg font-bold text-slate-900">
        Inviting vendors isn&rsquo;t included in your plan
      </h2>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">{copy.body}</p>
      <Link
        href={UPGRADE_CONTACT_HREF}
        className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-bold text-white hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
      >
        Contact us
      </Link>
    </section>
  );
}
