# TraceViz manuscripts

## Two primary deliverables

| File | Format | Pages |
|---|---|---|
| `TraceViz_Springer_Manuscript.docx` | Springer LNEE-style single column | 17 |
| `TraceViz_Springer_Manuscript.pdf` | Springer preview | 17 |
| `TraceViz_IEEE_Manuscript.docx` | IEEE two-column, requested sections | 8 |
| `TraceViz_IEEE_Manuscript.pdf` | IEEE preview | 8 |

`docs/reference/TraceVizIEEEManuscript.pdf` is the same 8-page IEEE build.

## Supporting versions

| File | Format | Pages |
|---|---|---|
| `TraceViz_IEEE_Extended_Manuscript.*` | extended 17-page sections-only IEEE build | 17 |
| `TraceViz_JETIA_Manuscript.*` | JETIA template | 17 |
| `TraceViz_JETIA_Short_Manuscript.*` | compact JETIA | 8 |
| `TraceViz_IEEE_Short_Manuscript.*` | compact IEEE | 6 |

## Authors

> Dr. Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe,
> Pranav Girish Chaudhari and Daksh Nitin Chaukhande

> Department of Computer Engineering, Vishwakarma Institute of Technology (VIT),
> Pune, Maharashtra, India

Corresponding author: Dr. Vijayendra Gaikwad. No e-mail address was supplied.

## Format notes

**Springer build.** Follows the single-column Springer LNEE chapter style of
`docs/reference/VSGaikwad-...pdf`: left-aligned bold title, author/affiliation
block, inline bold Abstract and Keywords labels, numbered sections, 10 pt Times
New Roman body, 8 pt tables, figures with captions, appendices and a numbered
reference list. It is 17 pages.

**IEEE build.** Contains exactly Abstract, Keywords, Introduction, Literature
Review, Methodology, Results and Discussion, Conclusion, References. No
appendices, author-contribution or acknowledgment section. Titles are centred
and not bold; body text is 10 pt; tables and captions are 8 pt; all text is
Times New Roman. Only the two metrics-related figures are included:
`figures/metrics.png` (Figure 1) and `figures/coverage.png` (Figure 2).

The extended IEEE build keeps the longer methodology and evidence tables for
internal review or a longer venue.

## Before submission

Confirm or replace:

- accepted/published dates in the JETIA article-information block
- a corresponding e-mail address if the venue requires one
- funding statement, if any
- author order and affiliation spelling

If the venue needs double-blind review, remove the author block.

## Rebuild

```bash
python scripts/make_springer.py         # → TraceViz_Springer_Manuscript.docx (17 pp)
python scripts/make_ieee8.py            # → TraceViz_IEEE_Manuscript.docx (8 pp)
python scripts/make_ieee_sections.py    # → TraceViz_IEEE_Extended_Manuscript.docx (17 pp)
python scripts/make_jetia_long.py       # → TraceViz_JETIA_Manuscript.docx
python scripts/make_manuscript.py       # → TraceViz_JETIA_Short_Manuscript.docx
python scripts/make_ieee.py             # → TraceViz_IEEE_Short_Manuscript.docx
python scripts/make_ieee_long.py        # optional appendix archive
```

Then export each DOCX to PDF with Word (`docx2pdf`) or LibreOffice.

## Evidence used

- `metrics-results.json` — 8 packs, 25 programs, 1,250 reference runs, 100%
  completion / replay / oracle acceptance.
- `benchmark-results.md` — validator corruption and latency, legacy suite.
- `npm run test` — 981 TypeScript tests; `python -m pytest -q renderer/tests` —
  58 renderer tests.
- Manim 0.19.2 local render of a 10-step 1280×720 Scheduler segment (6.9 s).
