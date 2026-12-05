# Authorised signature upload

Add an "Authorised signature" upload in Settings, next to the school logo, and print it automatically on every official document.

## What the user gets
- Settings → new "Authorised signature" card: upload (PNG/JPG, under 2 MB, transparent PNG recommended), preview, replace, remove.
- Fields for the signer's name and designation (e.g. "Md. ..., Secretary / Principal"), printed under the signature.
- The signature, name and designation appear above the "Authorised signature" line on:
  - Student ID cards and staff ID cards (small, back-bottom corner area)
  - Fee receipts
  - Report cards / mark sheets (beside "Class teacher signature", as Principal/Authorised)
  - Salary slips
  - Staff joining letters
  - Guardian consent letters (school's side)
- If no signature is uploaded, documents keep the blank signing line as today.

## Technical details
- Migration: add `signature_url`, `signatory_name`, `signatory_designation` (nullable text) to `org_settings`.
- Store the image in the existing private branding storage path (same as logo), served through signed links; extend storage policy only if the logo policy is path-specific.
- `src/lib/branding.ts`: add `useOrgSignature()` mirroring `useOrgLogo()`.
- New reusable `AuthorisedSignature` print component (image + line + name/designation, fallback blank line); replace the hard-coded signature blocks in fees/$paymentId, exams/$examId, salaries, teachers/joining, students/consent, and ID card components.
- Logging: `signature_changed` activity entry.
- Record in AGENTS.md: signatures share the logo's private-signed-link rule.
