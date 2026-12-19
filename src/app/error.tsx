"use client";
import Link from "next/link";
import { RotateCw } from "lucide-react";
import { Button } from "@/design/components";
import { useI18n } from "@/product/i18n";
import { Page, Shell } from "@/product/shell";

export default function AppError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { m } = useI18n();
  return (
    <Shell>
      <Page title={m.nav.pageError} className="route-issue">
        <p role="alert">{m.nav.pageErrorDesc}</p>
        <div className="cl-row">
          <Button onClick={retry}>
            <RotateCw size={16} aria-hidden />
            {m.nav.retry}
          </Button>
          <Link className="cl-button cl-secondary" href="/">
            {m.room.backHome}
          </Link>
        </div>
      </Page>
    </Shell>
  );
}
