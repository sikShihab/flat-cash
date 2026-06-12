import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallHint() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", h);
    setIsIOS(/iphone|ipad|ipod/i.test(navigator.userAgent) && !("standalone" in navigator && (navigator as unknown as { standalone: boolean }).standalone));
    setDismissed(sessionStorage.getItem("install-dismiss") === "1");
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  if (dismissed) return null;
  if (!evt && !isIOS) return null;

  return (
    <div className="glass-card mx-auto mb-4 flex items-center gap-3 rounded-2xl px-4 py-3 text-sm">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
        <Smartphone className="h-4 w-4" />
      </div>
      <div className="flex-1">
        {evt ? (
          <p className="text-foreground">Install Flat Ledger as an app for offline-friendly access.</p>
        ) : (
          <p className="text-foreground">
            On iPhone: tap <span className="font-semibold">Share</span> → <span className="font-semibold">Add to Home Screen</span> to install.
          </p>
        )}
      </div>
      {evt && (
        <Button
          size="sm"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice;
            setEvt(null);
          }}
          className="gap-1.5"
        >
          <Download className="h-3.5 w-3.5" /> Install
        </Button>
      )}
      <button
        onClick={() => {
          sessionStorage.setItem("install-dismiss", "1");
          setDismissed(true);
        }}
        className="text-muted-foreground hover:text-foreground"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}