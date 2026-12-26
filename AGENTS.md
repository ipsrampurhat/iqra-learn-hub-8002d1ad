<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application architecture
- Use database triggers for bill-charge totals and salary-linked expenses so each financial write and its dependent records commit atomically.
- Bulk admissions go through the authenticated invoker RPC with an explicit field whitelist and one transaction so failures cannot leave partial student histories.
- Archive removed exam subjects rather than deleting marks to preserve academic history.
- Keep reusable document branding in the print components and serve custom logos through private signed storage links.
- The authorised signature image follows the logo rule: stored privately in org-assets, shown via signed links, rendered only through components/print/AuthorisedSignature.
- ID cards use the 3.63 × 2.37 in PVC size from ID_CARD_SIZE (print.ts) mirrored by --id-card-w/h in styles.css.
- ID card printing goes through components/print/IdCardPrintDialog, which paginates cards into a body-level #print-surface so any paper or card size prints exactly; card artwork lives only in components/print/IdCards.
- Monthly bills are created by the idempotent ensure_monthly_bills database function, called when fee staff open a fees screen rather than on a schedule, to avoid running cost.
