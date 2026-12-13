"use client";
import Link from "next/link";
import { Button } from "@/design/components";
import { Page, Shell } from "@/product/shell";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Shell>
      <Page title="Something went wrong">
        <p>This page hit an unexpected error. Try again or return home.</p>
        <div className="cl-row">
          <Button onClick={reset}>Try again</Button>
          <Link className="cl-button cl-secondary" href="/">
            Back to home
          </Link>
        </div>
      </Page>
    </Shell>
  );
}
