import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import { basicSetup } from "codemirror";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import type { StateEffectType } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  ViewPlugin,
} from "@codemirror/view";
import type { DecorationSet, ViewUpdate } from "@codemirror/view";
import type { ParseError } from "../lang";

export type CodeEditorProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onRun: () => void;
  /** 1-based source line of the current trace event. */
  readonly stepLine: number | null;
  readonly parseError: ParseError | null;
};

const STEP_EFFECT = StateEffect.define<number | null>();
const ERROR_EFFECT = StateEffect.define<number | null>();

function lineDecoration(
  effect: StateEffectType<number | null>,
  className: string,
): StateField<DecorationSet> {
  return StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(decorations, transaction) {
      const mapped = decorations.map(transaction.changes);
      for (const item of transaction.effects) {
        if (!item.is(effect)) {
          continue;
        }
        const lineNumber = item.value;
        if (
          lineNumber === null ||
          lineNumber < 1 ||
          lineNumber > transaction.state.doc.lines
        ) {
          return Decoration.none;
        }
        const line = transaction.state.doc.line(lineNumber);
        return Decoration.set([
          Decoration.line({ class: className }).range(line.from),
        ]);
      }
      return mapped;
    },
    provide: (field) => EditorView.decorations.from(field),
  });
}

const stepLineField = lineDecoration(STEP_EFFECT, "cm-step-line");
const errorLineField = lineDecoration(ERROR_EFFECT, "cm-parse-error-line");

const TOKEN =
  /(\/\/[^\n]*|#[^\n]*)|(\b(?:def|return|let|for|from|in|to|down|do|while|if|then|else|end|and|or|not|true|false|null)\b)|(\b\d+\b)|([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()|([+\-*/%<>=!]+)/g;

const TOKEN_CLASSES = [
  "tok-comment",
  "tok-keyword",
  "tok-number",
  "tok-function",
  "tok-operator",
] as const;

function buildHighlight(view: EditorView): DecorationSet {
  const ranges = [];
  const document = view.state.doc;
  for (let index = 1; index <= document.lines; index += 1) {
    const line = document.line(index);
    TOKEN.lastIndex = 0;
    let match = TOKEN.exec(line.text);
    while (match !== null) {
      const group = match.slice(1).findIndex((value) => value !== undefined);
      const text = match[0];
      if (group >= 0 && text.length > 0) {
        const className = TOKEN_CLASSES[group];
        if (className !== undefined) {
          ranges.push(
            Decoration.mark({ class: className }).range(
              line.from + match.index,
              line.from + match.index + text.length,
            ),
          );
        }
      }
      if (text.length === 0) {
        TOKEN.lastIndex += 1;
      }
      match = TOKEN.exec(line.text);
    }
  }
  return Decoration.set(ranges, true);
}

const traceScriptHighlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildHighlight(view);
    }

    update(update: ViewUpdate): void {
      if (update.docChanged) {
        this.decorations = buildHighlight(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

export function CodeEditor(props: CodeEditorProps): ReactElement {
  const { value, onChange, onRun, stepLine, parseError } = props;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const changeRef = useRef(onChange);
  const runRef = useRef(onRun);

  changeRef.current = onChange;
  runRef.current = onRun;

  useEffect(() => {
    const element = host.current;
    if (element === null) {
      return;
    }
    const editor = new EditorView({
      parent: element,
      state: EditorState.create({
        doc: value,
        extensions: [
          keymap.of([
            {
              key: "Mod-Enter",
              run: () => {
                runRef.current();
                return true;
              },
            },
          ]),
          basicSetup,
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            "aria-label": "TraceScript code editor",
            spellcheck: "false",
            autocapitalize: "off",
          }),
          traceScriptHighlight,
          stepLineField,
          errorLineField,
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              changeRef.current(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
    // The editor is created once; external value changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = view.current;
    if (editor === null) {
      return;
    }
    if (editor.state.doc.toString() !== value) {
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: STEP_EFFECT.of(stepLine) });
  }, [stepLine]);

  useEffect(() => {
    view.current?.dispatch({
      effects: ERROR_EFFECT.of(parseError === null ? null : parseError.line),
    });
  }, [parseError]);

  return <div className="cm-wrap" ref={host} />;
}
