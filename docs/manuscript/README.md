# TraceViz manuscripts

| File | Format | Pages |
|---|---|---|
| `TraceViz_JETIA_Manuscript.docx` | JETIA template | 17 |
| `TraceViz_JETIA_Manuscript.pdf` | JETIA preview | 17 |
| `TraceViz_IEEE_Manuscript.docx` | IEEE two-column, extended | 17 |
| `TraceViz_IEEE_Manuscript.pdf` | IEEE preview | 17 |
| `TraceViz_JETIA_Short_Manuscript.*` | original compact JETIA version | 8 |
| `TraceViz_IEEE_Short_Manuscript.*` | compact IEEE version (script only unless built) | 6 |

Both DOCX files are native Word documents. The PDFs are Word-rendered
previews. The JETIA files follow `docs/reference/Template JETIA.docx`:
Times New Roman 10, A4, title/authors/front matter, Roman-numbered sections,
figures/tables, 8pt references. The IEEE file uses a full-width title/abstract
and a two-column body with IEEE-style abstract/index terms; the extended version is 17 pages.

The extended JETIA manuscript contains the case studies, validation-stage and
limit tables, per-program metrics, threats to validity, appendices (TraceScript
examples, metric definitions, pack checklist, glossary, worked concurrency
contract) and the explicit novelty claim in **II.4**.

## Before submission

Replace:

- author names/order
- `[Institute Name]`
- ORCID links and emails
- accepted/published dates
- author-contribution roles
- acknowledgment / funding

If the venue needs double-blind review, remove the author block.

## Rebuild

```bash
python scripts/make_jetia_long.py   # → TraceViz_JETIA_Manuscript.docx
python scripts/make_manuscript.py   # → TraceViz_JETIA_Short_Manuscript.docx
python scripts/make_ieee_long.py     # → TraceViz_IEEE_Manuscript.docx
```

Then export each DOCX to PDF with Word (`docx2pdf`) or LibreOffice.

## Evidence used

- `metrics-results.json` — 8 packs, 25 programs, 1,250 reference runs, 100%
  completion / replay / oracle acceptance.
- `benchmark-results.md` — validator corruption and latency, legacy suite.
- `npm run test` — 981 TypeScript tests; `python -m pytest -q renderer/tests` —
  58 renderer tests.
- Manim 0.19.2 local render of a 10-step 1280×720 Scheduler segment (6.9 s).

Figures 3–10 are UI screenshots or generated diagrams. The landing figure is
the current minimal topic index.
