type TableSkeletonProps = {
  columns: number;
  rows: number;
};

export default function TableSkeleton({ columns, rows }: TableSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <tr
          key={rowIndex}
          aria-hidden="true"
          className="animate-pulse"
        >
          {Array.from({ length: columns }, (_, columnIndex) => (
            <td
              key={columnIndex}
              className="px-5 py-4 sm:px-6"
            >
              <span
                className={`block h-3 rounded bg-slate-200 dark:bg-slate-700 ${
                  columnIndex === 0 ? "w-3/4" : "w-2/3"
                }`}
              />
              {columnIndex === 0 && (
                <span className="mt-2 block h-2.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
              )}
            </td>
          ))}
        </tr>
      ))}
      <tr className="sr-only">
        <td colSpan={columns} role="status">
          Cargando datos...
        </td>
      </tr>
    </>
  );
}
