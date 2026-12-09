type PaginationProps = {
  page: number
  totalPages: number
  totalCount: number
  onPageChange: (page: number) => void
}

export default function Pagination({ page, totalPages, totalCount, onPageChange }: PaginationProps) {
  if (totalCount === 0) return null

  const effectiveTotalPages = Math.max(1, totalPages)

  return (
    <div className="pagination-bar">
      <span className="pagination-info">
        Page <strong>{page}</strong> of <strong>{effectiveTotalPages}</strong> · {totalCount} total
      </span>
      <div className="pagination-actions">
        <button
          type="button"
          className="button secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={page >= effectiveTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  )
}
