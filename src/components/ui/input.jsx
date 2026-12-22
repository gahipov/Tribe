import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-[52px] w-full rounded-2xl border-[1.5px] border-transparent bg-secondary px-4 text-base font-medium transition-colors placeholder:font-normal placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props} />
  );
})
Input.displayName = "Input"

export { Input }
