export const PAGE_SIZE = 3;

export function SummaryPager({ label, total, page, change }: {
  label: string;
  total: number;
  page: number;
  change: (page: number) => void;
}) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <div className="summary-pager" role="group" aria-label={label}>
      <button type="button" disabled={!page} onClick={() => change(page - 1)}>Anterior</button>
      <span aria-live="polite">{`${page + 1} de ${pages}`}</span>
      <button type="button" disabled={page + 1 >= pages} onClick={() => change(page + 1)}>Próxima</button>
    </div>
  );
}
