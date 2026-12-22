import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[88px] w-full resize-none rounded-2xl border-[1.5px] border-transparent bg-secondary px-4 py-3.5 text-base font-medium transition-colors placeholder:font-normal placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Textarea.displayName = "Textarea"

export { Textarea }
