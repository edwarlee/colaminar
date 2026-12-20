import { config } from "@/lib/config/server";
import { Demo } from "@/product/demo/Demo";
import { Shell } from "@/product/shell";

export const metadata = { title: "Demo | Colaminar" };

export default function Page() {
  return (
    <Shell initialConfig={config}>
      <Demo />
    </Shell>
  );
}
