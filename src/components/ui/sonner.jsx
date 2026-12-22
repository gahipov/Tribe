import { Toaster as Sonner } from "sonner";

const Toaster = (props) => (
  <Sonner
    position="top-center"
    offset="calc(env(safe-area-inset-top) + 12px)"
    mobileOffset={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
    toastOptions={{
      unstyled: true,
      classNames: {
        toast: "mx-auto flex w-full items-center gap-3 rounded-2xl bg-char px-4 py-3.5 text-[15px] font-semibold text-bone shadow-xl",
        success: "[&_svg]:text-sun",
        error: "!bg-primary",
      },
    }}
    {...props}
  />
);

export { Toaster };
