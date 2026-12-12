# Pipe and Fitting data — PR39 R01 workreport
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Source-backed table and SVG repair, consistent typography, dedicated mobile workspace |
| Source task | Owner: PipeSpec B three samples per subtype; rename tab; SVG font mismatch and dedicated mobile UI |
| PR | #39 draft OPEN, not merged |
| Branch | fix/pipe-and-fitting-data-r01 |
| Base | d396b5d5cc124c5913fd5639fd8584ea7d5da853 |
| Code checkpoint | 13101708cc531494bd5c9feace67a870a04a8148 |
| Current stage | 2 — implementation and targeted validation |
| Last completed stage | 1 — baseline and workreport |
| Engineering status | IN_PROGRESS |
| Exact next action | Read exact candidate CI; audit missing source/table fields and mobile typography; fix actual failures. |
### Handover in 60 seconds
Visible tab renamed while preserving stable internal module key. Common BW/SW alias normalization, engineering columns, measured opt-in Uniform typography, phone controls, three-sample advisory audit and browser scenarios implemented. Resolver-only execution using actual committed source and rows: 1093/1093 passed across five BW subtypes. Browser/CI and complete three-sample per subtype audit not yet verified. Highest risk: dense source drawings and source-only geometry ambiguous. No fabricated engineering dimensions.
## 1. Mission and Engineering Intent
Owner requires actual original source versus displayed table/SVG, component by component; three distinct real samples per subtype plus variants. Mobile is a distinct UI, not desktop squeezed into phone. Preserve all original CAD anchors and source facts, leave unresolved geometry explicit, no new runtime restrictions. Keep other workspaces unchanged. No merge.
## 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| B-A01 rename and alias fix | P0 | VALIDATED | 2 | 1093/1093 isolated resolver execution; browser pending |
| B-A02 table pipe/valve/flange | P0 | IMPLEMENTED | 2 | additional source-backed columns; source-cell comparison pending |
| B-A03 fittings/reducers/olets | P0 | IN_PROGRESS | 2 | added columns/route fix; missing source packs not yet integrated |
| B-A04 gaskets/blanks/support | P1 | IN_PROGRESS | 2 | blank reference fields exposed; 201 candidates require classification |
| B-A05 integrated verification | P0 | IN_PROGRESS | 2 | 7 targeted tests and existing workflow updated; execution pending |
| Typography uniform mode | P0 | IMPLEMENTED | 2 | opt-in family/weight/size matching, safe measured bounds |
| Dedicated mobile UI | P0 | IN_PROGRESS | 2 | 44px controls, larger table text, visible-pane refresh, 4 widths scheduled in existing browser test |
## 3. Engineering Item Register
| ID | Type | Priority | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | defect | P0 | VALIDATED | asymmetric BW connection comparison | yes |
| ISS-002 | gap | P1 | INVESTIGATING | PSV 38 records; source fact sheet, not physical drawing | yes |
| ISS-003 | gap | P0 | INVESTIGATING | 201 unreferenced component CSV candidates | yes |
| ISS-004 | gap | P1 | INVESTIGATING | eight reference-only manifest entries | yes |
| ISS-005 | defect | P0 | IMPLEMENTED | auto grows labels only; mixed typography | yes |
| ISS-006 | defect | P0 | IN_PROGRESS | mobile pane visibility and touch sizes, dedicated phone navigation | yes |
| DEC-001 | decision | P1 | ACCEPTED | preserve internal PipeSpec DB ID; rename visible label | yes |
| RISK-001 | risk | P0 | INVESTIGATING | browser visual evidence unavailable locally; GitHub DNS failed | yes |
## 4. Next five production tasks (reconciled)
1. Read candidate CI; execute 7 targeted regressions; correct index/route discrepancies, 1093 BW rows.
2. Uniform typography across 60 symbols, 3 real samples per symbol where available, 4 phone widths (320/375/390/430); record min/max screen glyph heights and clipping/overlap; preserve original geometry.
3. Dedicated mobile Select/List → Drawing → Details workflow, 4 widths, 3 modes; stable selection, full-screen drawing, filter sheet, touch pan/zoom.
4. Reconcile all 49 indexed subtype labels plus connection/facing/standard groups; >=143 real base sample records; source vs table vs SVG; classify 201 candidate source files, recover applicable ASME facts.
5. Complete integrated browser evidence, desktop and phones; 5 critical + 2 general falsifiers; source pack fixes; no merge until approved.
## 5. Validation notes
Resolver-only run extracted exact candidate JS with only URL constants removed for isolated execution (not browser). Counts 311 SR elbow, 345 LR return, 311 SR return, 63 short stub, 63 long stub; 1093/1093. Local Chromium installed but repository clone unavailable (DNS). Existing Windows D:/pipespec-workspace workflow is used. Seven regression tests committed; not yet claimed passed. Original source reference sheet should not be presented as engineering geometry.
