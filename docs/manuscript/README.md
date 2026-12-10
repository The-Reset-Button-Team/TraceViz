# TraceViz manuscript

- `TraceViz_JETIA_Manuscript.docx` — primary submission file, built in the JETIA
  template structure (Times New Roman 10, A4, title/authors/abstract table,
  Roman-numbered sections, figures/tables, 8pt references).
- `TraceViz_JETIA_Manuscript.pdf` — Word-rendered preview of the same DOCX.
- `figures/` — generated architecture, fork and coverage figures plus UI
  screenshots used in the paper.
- `../../scripts/make_manuscript.py` — reproducible builder.

## Before submission

Replace the placeholders in the author block:

- author names and order,
- `[Institute Name]`,
- ORCID links and emails,
- `Accepted` / `Published` dates,
- author-contribution roles,
- the acknowledgment if the guide or funding changes.

The manuscript is intentionally **8 pages** (JETIA allows 8–14). The paper
reports reference-corpus validity, not a learner study. Do not change the
abstract claim to a learning effect without adding the study.

## Rebuild

```bash
python scripts/make_manuscript.py
python - <<'PY'
from docx2pdf import convert
convert('docs/manuscript/TraceViz_JETIA_Manuscript.docx',
        'docs/manuscript/TraceViz_JETIA_Manuscript.pdf')
PY
```

`docx2pdf` uses the installed Microsoft Word on Windows. If Word is absent,
open the DOCX in Word/LibreOffice and export the PDF manually.

## Evidence used in the manuscript

- `metrics-results.json` (1,250 runs, 8 packs, 25 programs, 100% completion /
  replay / oracle acceptance).
- `benchmark-results.md` (validator corruption and latency, legacy suite).
- `npm run test` (981 TypeScript tests), `python -m pytest -q renderer/tests`
  (58 tests).
- Manim 0.19.2 local render of a 10-step 1280×720 Scheduler segment (6.9 s).

Figures 3–5 are UI screenshots; the landing figure is the current minimal index.
