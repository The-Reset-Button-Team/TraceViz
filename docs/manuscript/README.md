# TraceViz manuscripts

| File | Format | Pages |
|---|---|---|
| `TraceViz_JETIA_Manuscript.docx` | JETIA template | 17 |
| `TraceViz_JETIA_Manuscript.pdf` | JETIA preview | 17 |
| `TraceViz_IEEE_Manuscript.docx` | IEEE two-column, sections only | 17 |
| `TraceViz_IEEE_Manuscript.pdf` | IEEE preview | 17 |
| `TraceViz_IEEE_Sections_Manuscript.*` | identical copy kept for format review | 17 |
| `TraceViz_JETIA_Short_Manuscript.*` | compact JETIA version | 8 |
| `TraceViz_IEEE_Short_Manuscript.*` | compact IEEE version | 6 |

`docs/reference/TraceVizIEEEManuscript.pdf` is the same 17-page sections-only
IEEE build.

## Authors and format

Both 17-page papers use:

> Dr. Vijayendra Gaikwad, Prasoon Amol Bodke, Atharv Deepak Bodkhe,
> Pranav Girish Chaudhari and Daksh Nitin Chaukhande

> Department of Computer Engineering, Vishwakarma Institute of Technology (VIT),
> Pune, Maharashtra, India

The IEEE build contains exactly the requested sections: Abstract, Keywords,
Introduction, Literature Review, Methodology, Results and Discussion,
Conclusion, References. It has no appendices, author-contribution or
acknowledgment blocks. Section titles are centred and not bold; body text is
10 pt; tables, captions, source lines and code listings are 8 pt; all text is
Times New Roman. Only the two metrics-related figures are included:
`figures/metrics.png` (Figure 1) and `figures/coverage.png` (Figure 2).

The JETIA build follows `docs/reference/Template JETIA.docx` and additionally
keeps the template's author-contribution and acknowledgment sections.

## Before submission

Confirm or replace:

- accepted/published dates in the JETIA article-information block
- a corresponding e-mail address if the venue requires one (none was supplied;
  the papers currently name the corresponding author only)
- funding statement, if any
- author order and affiliation spelling

If the venue needs double-blind review, remove the author block.

## Rebuild

```bash
python scripts/make_jetia_long.py       # → TraceViz_JETIA_Manuscript.docx
python scripts/make_manuscript.py       # → TraceViz_JETIA_Short_Manuscript.docx
python scripts/make_ieee_sections.py    # → TraceViz_IEEE_Manuscript.docx + Sections copy
python scripts/make_ieee.py             # → TraceViz_IEEE_Short_Manuscript.docx
python scripts/make_ieee_long.py        # optional appendix archive only
```

Then export each DOCX to PDF with Word (`docx2pdf`) or LibreOffice. The primary
IEEE output is the sections-only build; `make_ieee_long.py` is retained only for
the older appendix archive and writes `TraceViz_IEEE_Appendix_Manuscript.docx`.

## Evidence used

- `metrics-results.json` — 8 packs, 25 programs, 1,250 reference runs, 100%
  completion / replay / oracle acceptance.
- `benchmark-results.md` — validator corruption and latency, legacy suite.
- `npm run test` — 981 TypeScript tests; `python -m pytest -q renderer/tests` —
  58 renderer tests.
- Manim 0.19.2 local render of a 10-step 1280×720 Scheduler segment (6.9 s).

The IEEE figures are limited to measured metrics and program coverage. UI
screenshots remain in `figures/` for the JETIA build and for talks.
