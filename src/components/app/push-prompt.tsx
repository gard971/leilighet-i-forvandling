import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Share, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { subscribePush } from "@/lib/push.functions";
import { enablePush, getPushStatus, isIos, isStandalone } from "@/lib/push-client";
import { pushQuery } from "@/lib/queries";

const ASKED_KEY = "rfr-push-asked";
const HINT_KEY = "rfr-install-hint-closed";

/** Turns notifications on for this device. Returns true when it worked. */
export function useEnablePush() {
  const subscribe = useServerFn(subscribePush);
  const queryClient = useQueryClient();
  return async (): Promise<boolean> => {
    try {
      const state = await queryClient.fetchQuery(pushQuery);
      const keys = await enablePush(state.publicKey);
      if (!keys) {
        toast.error("Varsler ble ikke skrudd på. Du kan tillate dem i telefonens innstillinger.");
        return false;
      }
      await subscribe({ data: keys });
      toast.success("Varsler er skrudd på");
      return true;
    } catch {
      toast.error("Klarte ikke å skru på varsler på denne enheten.");
      return false;
    }
  };
}

/** Asks about notifications the first time the app is opened from the home screen. */
export function PushPrompt() {
  const [open, setOpen] = useState(false);
  const enable = useEnablePush();
  useQuery({ ...pushQuery, enabled: open });

  useEffect(() => {
    if (isStandalone() && getPushStatus() === "default" && !window.localStorage.getItem(ASKED_KEY)) {
      setOpen(true);
    }
  }, []);

  function close() {
    window.localStorage.setItem(ASKED_KEY, "1");
    setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-brand-soft sm:mx-0">
            <Bell className="size-6 text-brand" />
          </div>
          <AlertDialogTitle>Vil du ha varsler?</AlertDialogTitle>
          <AlertDialogDescription>
            Få beskjed når noen i husstanden legger til gjøremål, kommer med forslag eller fyller på handlelisten. Du kan
            endre dette senere under «Mer».
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={close}>Ikke nå</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              close();
              void enable();
            }}
          >
            Ja, skru på varsler
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Short guide for putting the app on the home screen, shown until it is closed or installed. */
export function InstallHint() {
  const [show, setShow] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const touch = navigator.maxTouchPoints > 0;
    if (touch && !isStandalone() && window.self === window.top && !window.localStorage.getItem(HINT_KEY)) {
      setIos(isIos());
      setShow(true);
    }
  }, []);

  if (!show) return null;
  return (
    <div className="mx-4 mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-2xl bg-brand-soft px-4 py-3 text-sm text-foreground">
      <p>
        <strong className="font-semibold">Legg appen på hjemskjermen</strong> for å få varsler.{" "}
        {ios ? (
          <>
            Trykk <Share className="inline size-4 align-text-bottom" aria-label="Del" /> i Safari og velg «Legg til på
            Hjem-skjerm».
          </>
        ) : (
          <>Åpne menyen i nettleseren og velg «Legg til på startskjermen».</>
        )}
      </p>
      <button
        type="button"
        aria-label="Lukk veiledning"
        className="rounded-full p-1"
        onClick={() => {
          window.localStorage.setItem(HINT_KEY, "1");
          setShow(false);
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
