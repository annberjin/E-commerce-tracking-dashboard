import { CalendarBlankIcon } from "@phosphor-icons/react"
import { cn } from "cn"
import { useState } from "react"

import { Button } from "~/components/ui/button"
import { Calendar } from "~/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover"

// Days are UTC business days written as YYYY-MM-DD. The calendar works in local dates, so a day is
// converted by its parts, never through a time zone.
function toDate(day: string) {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(y, m - 1, d)
}

function toDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "Any day",
  max,
  className,
}: {
  id?: string
  value: string
  onChange: (day: string) => void
  placeholder?: string
  max?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button id={id} variant="outline" className={cn("w-36 justify-start font-normal", !value && "text-muted-foreground", className)} />}
      >
        <CalendarBlankIcon data-icon="inline-start" />
        {value || placeholder}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          selected={value ? toDate(value) : undefined}
          defaultMonth={value ? toDate(value) : undefined}
          disabled={max ? { after: toDate(max) } : undefined}
          onSelect={(date) => {
            onChange(date ? toDay(date) : "")
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
