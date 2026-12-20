"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/product/i18n";
import { Page, Shell } from "@/product/shell";

export default function NotFound() {
  const { m } = useI18n();
  return (
    <Shell>
      <Page title={m.nav.pageMissing} className="route-issue">
        <p>{m.nav.pageMissingDesc}</p>
        <div>
          <Link className="cl-button cl-primary" href="/">
            <ArrowLeft size={16} aria-hidden />
            {m.room.backHome}
          </Link>
        </div>
      </Page>
    </Shell>
  );
}
