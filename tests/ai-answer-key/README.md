# AI answer key (flows E, F, G, H)

`E.json`, `F.json`, `G.json` and `H.json` are the answer keys for the fictional Summit Realty Group document packages in
`src/fixtures/ai/documents/pkg-*.json`. Each item names the package, document, page and exact 1-based line numbers of a
deliberately planted issue; `G.json` gives the condition state/value the documents support for all 12 keys per package;
`H.json` lists funding-request disagreements plus the facts expected to agree or be not found.

The key was written together with the documents, before any model run, by an author who never saw the prompts used by
the model under test (nothing under `src/fixtures/ai/prompts` was read). Everything not listed in a key is intended to be
clean and internally consistent; `clean` arrays name packages/amendments with zero plants. E8 is marked optional.
