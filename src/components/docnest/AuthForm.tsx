"use client";

import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/FieldError";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/docnest/PasswordInput";
import { authApi } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  signInSchema,
  signUpSchema,
  type SignInInput,
  type SignUpInput,
} from "@/lib/validation/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";

function flattenZodErrors(
  error: z.ZodError
): Partial<Record<string, string>> {
  const out: Partial<Record<string, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !out[key]) {
      out[key] = issue.message;
    }
  }
  return out;
}

export function SignInForm() {
  const router = useRouter();
  const [form, setForm] = useState<SignInInput>({ email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const parsed = signInSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(flattenZodErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await authApi.login(parsed.data);
      router.push("/documents");
      router.refresh();
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Sign in failed"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <AuthHeader title="Sign in" />
      <div>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <Input
          type="email"
          autoComplete="email"
          value={form.email}
          placeholder="Enter your email"
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={Boolean(errors.email)}
        />
        <FieldError message={errors.email} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Password</label>
        <PasswordInput
          autoComplete="current-password"
          value={form.password}
          placeholder="Enter your password"
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={Boolean(errors.password)}
        />
        <FieldError message={errors.password} />
      </div>
      {serverError ? <FieldError message={serverError} /> : null}
      <Button type="submit" className="w-full" loading={loading}>
        Sign in
      </Button>
      <p className="text-center text-sm text-muted">
        No account?{" "}
        <Link href="/sign-up" className="font-medium text-primary">
          Sign up
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const [form, setForm] = useState<SignUpInput>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const parsed = signUpSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(flattenZodErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await authApi.signup(parsed.data);
      router.push("/documents");
      router.refresh();
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Sign up failed"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <AuthHeader title="Create account" />
      <div>
        <label className="mb-1 block text-sm font-medium">Name</label>
        <Input
          value={form.name}
          placeholder="Enter your name"
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          error={Boolean(errors.name)}
        />
        <FieldError message={errors.name} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <Input
          type="email"
          autoComplete="email"
          placeholder="Enter your email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={Boolean(errors.email)}
        />
        <FieldError message={errors.email} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Password</label>
        <PasswordInput
          autoComplete="new-password"
          value={form.password}
          placeholder="Enter your password"
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={Boolean(errors.password)}
        />
        <FieldError message={errors.password} />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">
          Confirm password
        </label>
        <PasswordInput
          autoComplete="new-password"
          value={form.confirmPassword}
          placeholder="Confirm your password"
          onChange={(e) =>
            setForm({ ...form, confirmPassword: e.target.value })
          }
          error={Boolean(errors.confirmPassword)}
        />
        <FieldError message={errors.confirmPassword} />
      </div>
      {serverError ? <FieldError message={serverError} /> : null}
      <Button type="submit" className="w-full" loading={loading}>
        Sign up
      </Button>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-primary">
          Sign in
        </Link>
      </p>
    </form>
  );
}

function AuthHeader({ title }: { title: string }) {
  return (
    <div className="mb-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">
        Private chat with a single uploaded document.
      </p>
    </div>
  );
}