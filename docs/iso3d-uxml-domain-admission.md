# 3D Iso Draw - UXML piping domain admission

## Root cause and scope

Baseline main 25f7dcf8f389dc99db9e5b8813c8c0c6e2f88232, tree
c3ba8f0172ea94ad2621dd204df132f1e8c26e59. Actual structural v1
exchange entered the external piping adapter because the adapter
profile was generic piping-adapter/v1. A substring mapper matched TEE
inside STEEL-MEMBER. Eight structural pieces became eight piping tees
with missing diameters and walls; the browser announced a successful
import. Unsupported v2.1 structural drawings only got a schema error.

The fix checks source domain, component and segment type, structural
roles, contradictory populated classifications and typed structural
header records before any native, external or explicit source-node
projection. Exact recognized piping tokens own type conversion;
unknown or non-piping types do not fall through to PIPE or TEE. Exact
legacy CII source UNKNOWN plus explicit pipe/rigid axis remains
eligible for the existing separately reviewed CII rigid interpretation;
arbitrary UNKNOWN does not acquire that exception.

Structural-only and mixed piping plus unsupported records are held
atomically. The error identifies unsupported source IDs/types and
tells the user to obtain piping-only exchange or use a structural
workbench. A mixed graph is not silently filtered because deleting
source records could sever relationships or erase source custody.
No topology, geometry, OD or wall is inferred for unsupported input.
The existing editor, supported piping sizing, solver defaults, source
warnings, project saving and previous JSON projects are unchanged.
Saved old mislabeled sketches are not retroactively reclassified;
re-import the actual source for a domain check. No other app changes.

## Source custody and acceptance

Actual generated synthetic SteelSections rich v1 and source-native
v2.1 detail witnesses from baseline R25D exact producer
e7f7f8377dfa5e1d9d872982ffc61fe9ba49d5ef are retained as exact file bytes
for repeatable falsifiers (not site project/approved fabrication data):
- structure-rich-v1.uxml SHA-256 7ede56d382c93c9bc9d79d57207bdbea2f82e6f74c69d4c8dbbbe6e234433a6d
- structure-native-v21.uxml SHA-256 5c079a99309de755b10b4a181a8f1d6066f362293340cb98d3c2e8faed6cf07b

Mixed test combines the actual WT01 source and one independent steel
piece without editing their source identities. Native tests cover raw
and normalized type conflicts, misleading TEE-like names, structural
role/header/steel section spoofing, actual source-node and CII rigid
regressions, and atomic loader refusal preserving document, camera,
selection, result and history.

Actual Windows desktop browser imports WT01 (40 nodes / 39 segments),
edits S1 operating temperature 482 to 495 F via the actual Process
panel, then rejects rich v1, native v2.1 and mixed files. Each rejected
attempt preserves the exact saved edited project's bytes. A final
true WT01 import restores the original clean model. No page errors,
unexpected prompts or false structural result.

Existing broad native differential: 224 tests on exact main and
candidate, both 216 pass / 8 fail. Pre-existing failures (unchanged
expectations; not counted as PASS): four size/DOM-budget rules involving
isoPropertyPropagation and isoSolverPanel; WT01 gate expects older
Carbon Steel label rather than A106-B; pre-existing topology/autoconnect,
physical fitting and branched solver fixture failures. All 19 focused
admission, source-node, CII rigid and round-trip tests pass. New
dedicated CI gate checks actual native source controls and a packed
desktop browser import/edit/refusal/re-import.

Draft only. No merge, deployment, solver default changes or widening
the supported structural domain.