import Link from "next/link";
import { Page, Shell } from "@/product/shell";

export default function NotFound() {
  return (
    <Shell>
      <Page title="Page not found">
        <p>The page you requested does not exist.</p>
        <div>
          <Link className="cl-button cl-primary" href="/">
            Back to home
          </Link>
        </div>
      </Page>
    </Shell>
  );
}
