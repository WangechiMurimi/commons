import type { ReactNode, RefObject } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CommonsWordmark } from "./CommonsWordmark";

export const AUTH_LINK_CLASS =
  "text-link underline underline-offset-4 decoration-link/40 hover:decoration-link rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

/** The two-column frame shared by the sign-in and sign-up pages. */
export function AuthLayout({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-5xl gap-16 px-6 py-12 md:grid-cols-2 md:items-center md:gap-24 md:py-20">
      <section aria-label="About Commons" className="max-w-prose space-y-8">
        <p>
          <CommonsWordmark className="text-7xl sm:text-8xl" />
        </p>
        <p className="text-3xl leading-snug font-light tracking-tight text-balance md:text-4xl">
          A calmer way to read.
        </p>
        <p className="text-muted-foreground max-w-sm text-base leading-relaxed">
          Commons is a home for finite, curated reading: the sources you choose,
          delivered when you decide, with an end in sight.
        </p>
      </section>

      <section className="w-full max-w-sm space-y-8">
        <h1 className="text-2xl font-normal tracking-tight">{heading}</h1>
        {children}
      </section>
    </main>
  );
}

type AuthFieldProps = {
  id: string;
  label: string;
  /** Shown under the input until an error replaces it; the error restates the rule. */
  hint?: string;
  footer?: ReactNode;
  inputRef: RefObject<HTMLInputElement | null>;
  name: string;
  type: "email" | "password";
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

export function AuthField({
  id,
  label,
  hint,
  footer,
  inputRef,
  onChange,
  error,
  ...input
}: AuthFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        ref={inputRef}
        {...input}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy}
        className="h-11 text-base"
      />
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-muted-foreground text-sm">
            {hint}
          </p>
        )
      )}
      {/* After the input in DOM order, so Tab goes email → password → link. */}
      {footer && <div className="text-right">{footer}</div>}
    </div>
  );
}
