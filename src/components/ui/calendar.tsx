// Calendar component stub - requires react-day-picker for full functionality
import * as React from "react"
import { cn } from "@/lib/utils"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Calendar = React.forwardRef<HTMLDivElement, any>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-3", className)} {...props} />
))
Calendar.displayName = "Calendar"

export { Calendar }
