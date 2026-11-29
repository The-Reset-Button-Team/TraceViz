import { t } from "../i18n/en";

type Props = {
  message: string;
};

export function ErrorPanel({ message }: Props): JSX.Element {
  return (
    <div role="alert" className="border border-vermilion p-4">
      <p className="text-sm font-semibold text-vermilion">
        {t.notVerified}
      </p>
      <p className="mt-1 text-sm">{message}</p>
      <p className="mt-2 text-xs text-muted">{t.renderNothing}</p>
    </div>
  );
}
