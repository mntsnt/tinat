import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { TelegramMiniAppClient } from "./TelegramMiniAppClient";

export const metadata = {
  title: "Tinat Mini App",
  robots: { index: false, follow: false },
};

export default function TelegramMiniAppPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-background p-5">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600 dark:text-emerald-400" />
        </main>
      }
    >
      <TelegramMiniAppClient />
    </Suspense>
  );
}
