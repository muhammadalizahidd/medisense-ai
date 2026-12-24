"use client";

import Link from "next/link";
import { RegisterForm } from "./register-form";

/** A full page load, so nothing kept from before the account existed is shown. */
export function RegisterPage() {
  return (
    <div className="max-w-180 rounded-card border border-border bg-surface p-5 sm:p-7">
      <RegisterForm onDone={() => window.location.replace("/patient/home")} />
      <p className="mt-5 border-t border-border pt-4 text-small text-ink-700">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-accent">
          Sign in
        </Link>
      </p>
    </div>
  );
}
