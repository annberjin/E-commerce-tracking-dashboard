import { cn } from "cn"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table"

export interface SimpleColumn {
  label: string
  numeric?: boolean
  wrap?: boolean
}

// A small, fully loaded table (report rows, metadata, timelines). Numbers line up on the right; long
// texts can wrap instead of widening the card.
export function SimpleTable({
  columns,
  rows,
  empty = "No rows.",
  className,
}: {
  columns: SimpleColumn[]
  rows: React.ReactNode[][]
  empty?: string
  className?: string
}) {
  if (!rows.length) return <p className="text-xs text-muted-foreground">{empty}</p>
  return (
    <div className={cn("overflow-auto border", className)}>
      <Table>
        <TableHeader className="sticky top-0 z-10 bg-background">
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.label} className={cn(column.numeric && "text-right")}>
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {row.map((cell, i) => (
                <TableCell
                  key={i}
                  className={cn(columns[i]?.numeric && "text-right tabular-nums", columns[i]?.wrap && "min-w-48 whitespace-normal break-words")}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
