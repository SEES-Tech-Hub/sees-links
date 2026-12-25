import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, Link2, LoaderCircle, Power, QrCode, Share } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ComponentType, type FormEvent, type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { type DialogState, useApp } from "@/components/app-context";
import { useLinkActions } from "@/components/link-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, errorMessage, type Link } from "@/lib/api";
import { copy } from "@/lib/copy";
import { SHORT_HOST, shortUrl } from "@/lib/format";
import { soft } from "@/lib/motion";
import { cn } from "cn";

/** Keeps showing the last dialog while it animates out. */
export function LinkDialogs({ dialog, close }: { dialog: DialogState; close: () => void }) {
  const [last, setLast] = useState<DialogState>(dialog);
  if (dialog && dialog !== last) setLast(dialog);
  const shown = dialog ?? last;
  return (
    <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        {shown?.type === "create" && <CreateLink close={close} />}
        {shown?.type === "ready" && <Ready link={shown.link} close={close} />}
        {shown?.type === "menu" && <Menu link={shown.link} close={close} />}
        {shown?.type === "edit" && <EditLink link={shown.link} close={close} />}
        {shown?.type === "disable" && <DisableLink link={shown.link} close={close} />}
        {shown?.type === "qr" && <QrDialog slug={shown.slug} />}
      </DialogContent>
    </Dialog>
  );
}

export function FormError({ error }: { error: unknown }) {
  return (
    <AnimatePresence initial={false}>
      {error ? (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={soft}
          className="overflow-hidden text-sm font-medium text-destructive"
        >
          {errorMessage(error)}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

export function SubmitButton({
  pending,
  icon: Icon,
  size,
  className,
  children,
}: {
  pending: boolean;
  icon: ComponentType;
  size?: "lg";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Button type="submit" size={size} className={className} disabled={pending}>
      {pending ? <LoaderCircle className="animate-spin" /> : <Icon />}
      {children}
    </Button>
  );
}

/** Refreshes every screen that shows links. */
function useRefresh() {
  const client = useQueryClient();
  return () => {
    for (const key of ["links", "analytics", "live", "audit"]) client.invalidateQueries({ queryKey: [key] });
  };
}

/** People often paste "forms.gle/abc" without the https://. */
const withScheme = (target: string) => {
  const text = target.trim();
  return text && !/^[a-z][a-z\d+.-]*:/i.test(text) ? `https://${text}` : text;
};

/** Keeps a short name to what the server allows, as it's typed. */
const cleanSlug = (text: string) => text.toLowerCase().replace(/\s+/g, "-").slice(0, 64);
const SLUG_FIELD = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

function useCreateLink(onCreated?: (link: Link) => void) {
  const [slug, setSlug] = useState("");
  const [target, setTarget] = useState("");
  const refresh = useRefresh();
  const create = useMutation({
    mutationFn: () => api.createLink({ target: withScheme(target), slug: slug || undefined }),
    onSuccess: (link) => {
      refresh();
      setSlug("");
      setTarget("");
      onCreated?.(link);
    },
  });
  const problem = create.error instanceof ApiError ? create.error.code : "";
  return {
    slug,
    setSlug: (text: string) => setSlug(cleanSlug(text)),
    target,
    setTarget,
    create,
    badTarget: problem === "invalid_target" || undefined,
    badSlug: ["slug_taken", "invalid_slug", "reserved_slug"].includes(problem) || undefined,
    submit: (event: FormEvent) => {
      event.preventDefault();
      create.mutate();
    },
  };
}

/** The bar at the top of the overview: paste, press Enter, done. */
export function QuickCreate() {
  const { openDialog } = useApp();
  const form = useCreateLink((link) => openDialog({ type: "ready", link }));
  const field = "h-14 border-transparent bg-muted";
  return (
    <form onSubmit={form.submit} noValidate>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="url"
          inputMode="url"
          aria-label="Long link"
          placeholder="Paste a long link"
          value={form.target}
          onChange={(event) => form.setTarget(event.target.value)}
          aria-invalid={form.badTarget}
          className={cn(field, "sm:flex-1")}
        />
        <div className="flex gap-2">
          <Input
            {...SLUG_FIELD}
            aria-label="Short name (optional)"
            placeholder="Short name (optional)"
            value={form.slug}
            onChange={(event) => form.setSlug(event.target.value)}
            aria-invalid={form.badSlug}
            className={cn(field, "sm:w-56")}
          />
          <SubmitButton pending={form.create.isPending} icon={Link2} size="lg" className="rounded-full">
            Shorten
          </SubmitButton>
        </div>
      </div>
      <div className={cn(form.create.error && "mt-2.5")}>
        <FormError error={form.create.error} />
      </div>
    </form>
  );
}

function CreateLink({ close }: { close: () => void }) {
  const { slug, setSlug, target, setTarget, create, badTarget, badSlug, submit } = useCreateLink();
  return (
    <AnimatePresence mode="wait" initial={false}>
      {create.data ? (
        <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft} className="grid gap-5">
          <Ready link={create.data} close={close} />
        </motion.div>
      ) : (
        <motion.form
          key="form"
          onSubmit={submit}
          noValidate
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="flex min-w-0 flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>New link</DialogTitle>
            <DialogDescription className="sr-only">Turn a long link into a short one.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="target">Where should it go?</Label>
            <Input
              id="target"
              type="url"
              inputMode="url"
              autoFocus
              required
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              placeholder="https://forms.gle/…"
              aria-invalid={badTarget}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="slug">Short name (optional)</Label>
            <div className="flex h-13 items-center overflow-hidden rounded-xl border border-input bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring has-aria-invalid:border-destructive has-aria-invalid:ring-1 has-aria-invalid:ring-destructive">
              <label htmlFor="slug" className="pl-4 text-muted-foreground">
                {SHORT_HOST}/
              </label>
              <input
                {...SLUG_FIELD}
                id="slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                aria-invalid={badSlug}
                className="h-full min-w-0 flex-1 bg-transparent pr-3 text-base outline-none"
              />
            </div>
          </div>
          <FormError error={create.error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <SubmitButton pending={create.isPending} icon={Link2}>
              Create link
            </SubmitButton>
          </DialogFooter>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

function Ready({ link, close }: { link: Link; close: () => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">/{link.slug} is ready</DialogTitle>
        <DialogDescription className="wrap-anywhere">{shortUrl(link.slug)}</DialogDescription>
      </DialogHeader>
      <Qr slug={link.slug} small>
        <Button size="lg" autoFocus className="w-full" onClick={() => copy(link.url, "Link copied")}>
          <Copy /> Copy link
        </Button>
      </Qr>
      <Button variant="ghost" className="-my-2 font-normal text-muted-foreground" onClick={close}>
        Done
      </Button>
    </>
  );
}

/** The "more" menu on phones. */
function Menu({ link, close }: { link: Link; close: () => void }) {
  const actions = useLinkActions(link);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">/{link.slug}</DialogTitle>
        <DialogDescription className="sr-only">What you can do with this link.</DialogDescription>
      </DialogHeader>
      <ul className="-mt-2">
        {actions.map(({ label, icon: Icon, danger, href, download, run }) => {
          const style = cn(
            "flex h-13 w-full items-center gap-3.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
            danger && "text-destructive",
          );
          return (
            <li key={label}>
              {href ? (
                <a href={href} download={download} target={download ? undefined : "_blank"} rel="noreferrer" onClick={close} className={style}>
                  <Icon className="size-5" /> {label}
                </a>
              ) : (
                <button
                  type="button"
                  className={style}
                  onClick={() => {
                    close();
                    run?.();
                  }}
                >
                  <Icon className="size-5" /> {label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function EditLink({ link, close }: { link: Link; close: () => void }) {
  const [target, setTarget] = useState(link.target);
  const refresh = useRefresh();
  const save = useMutation({
    mutationFn: () => api.updateLink(link.slug, { target: withScheme(target) }),
    onSuccess: () => {
      refresh();
      toast.success(`/${link.slug} now goes somewhere new`);
      close();
    },
  });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
      className="flex min-w-0 flex-col gap-5"
    >
      <DialogHeader>
        <DialogTitle>Change the destination</DialogTitle>
        <DialogDescription className="break-all">
          {shortUrl(link.slug)} stays the same, and so does its QR code.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="edit-target">New destination</Label>
        <Input
          id="edit-target"
          type="url"
          inputMode="url"
          autoFocus
          value={target}
          onChange={(event) => setTarget(event.target.value)}
        />
      </div>
      <FormError error={save.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <SubmitButton pending={save.isPending} icon={Check}>
          Save
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}

function DisableLink({ link, close }: { link: Link; close: () => void }) {
  const refresh = useRefresh();
  const disable = useMutation({
    mutationFn: () => api.updateLink(link.slug, { disabled: true }),
    onSuccess: () => {
      refresh();
      toast.success(`/${link.slug} is off`);
      close();
    },
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Turn off /{link.slug}?</DialogTitle>
        <DialogDescription>
          Anyone who opens it will see a “nothing here” page. You can turn it back on at any time.
        </DialogDescription>
      </DialogHeader>
      <FormError error={disable.error} />
      <DialogFooter>
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          disabled={disable.isPending}
          onClick={() => disable.mutate()}
          variant="destructive"
        >
          <Power /> Turn off
        </Button>
      </DialogFooter>
    </>
  );
}

/** Turning a link back on is harmless, so it doesn't ask first. */
export function useEnableLink() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (link: Link) => api.updateLink(link.slug, { disabled: false }),
    onSuccess: (link) => {
      refresh();
      toast.success(`/${link.slug} is back on`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}

const toFile = async (image: string, name: string) =>
  new File([await (await fetch(image)).blob()], name, { type: "image/png" });

/** The code itself, with ways to save and share it. */
function Qr({ slug, small, children }: { slug: string; small?: boolean; children?: ReactNode }) {
  const [image, setImage] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const name = `sees-${slug}-qr.png`;
  useEffect(() => {
    let current = true;
    import("qrcode")
      .then(({ default: QRCode }) =>
        // "?qr" lets analytics tell scans apart from ordinary clicks.
        QRCode.toDataURL(`https://${shortUrl(slug)}?qr`, {
          width: 1024,
          margin: 2,
          errorCorrectionLevel: "M",
          color: { dark: "#013f31", light: "#ffffff" },
        }),
      )
      // The file is made now because phones only allow sharing right after a tap.
      .then(async (url) => ({ url, file: await toFile(url, name) }))
      .then((made) => current && setImage(made))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [slug, name]);

  if (failed) return <p className="text-destructive">Couldn’t make the QR code. Close this and try again.</p>;

  // Some browsers, mostly on computers, can't share. They still get the download.
  const canShare = Boolean(navigator.share) && (!image || Boolean(navigator.canShare?.({ files: [image.file] })));
  const share = async () => {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file], title: shortUrl(slug), text: `https://${shortUrl(slug)}` });
    } catch (error) {
      // Closing the share menu counts as an error too, but isn't one.
      if ((error as Error).name !== "AbortError") toast.error("Couldn’t share it. Download it instead.");
    }
  };
  const main = small ? "outline" : "default";
  return (
    <>
      <div className={cn("mx-auto grid aspect-square place-items-center overflow-hidden rounded-xl bg-white", small ? "w-52" : "w-full max-w-70")}>
        {image ? (
          <motion.img
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={soft}
            src={image.url}
            alt={`QR code for ${shortUrl(slug)}`}
            className="size-full"
          />
        ) : (
          <QrCode className="size-1/3 text-[#c8d5d0]" />
        )}
      </div>
      {children}
      <DialogFooter className={cn(small && "-mt-3")}>
        {canShare && (
          <Button variant={main} disabled={!image} onClick={share}>
            <Share /> Share
          </Button>
        )}
        <Button asChild variant={canShare ? "outline" : main} aria-disabled={!image}>
          <a href={image?.url} download={name}>
            <Download /> Download
          </a>
        </Button>
      </DialogFooter>
    </>
  );
}

function QrDialog({ slug }: { slug: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">QR code for /{slug}</DialogTitle>
        <DialogDescription>If you change where the link goes, printed codes still work.</DialogDescription>
      </DialogHeader>
      <Qr slug={slug} />
    </>
  );
}
