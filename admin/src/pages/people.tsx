import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Crown, Mail, Trash2, UserPlus, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app-context";
import { FormError, SubmitButton } from "@/components/link-dialogs";
import { LoadError, LoadingRows, Page, PageHeader, Section } from "@/components/page";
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
import { api, type Person } from "@/lib/api";
import { copy } from "@/lib/copy";
import { formatDate, plural, SHORT_HOST } from "@/lib/format";
import { row, soft } from "@/lib/motion";

/** Owner only: main.tsx and the server both keep everyone else out. */
export function People() {
  const { me } = useApp();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Person | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: ["people"], queryFn: api.people });

  return (
    <Page>
      <PageHeader title="People">
        <Button onClick={() => setAdding(true)}>
          <UserPlus /> Add person
        </Button>
      </PageHeader>
      <Section className="-mt-3">
        <p className="max-w-[52ch] text-muted-foreground">
          Everyone here can make and change links. Only you can see this list, or add and remove people.
        </p>
      </Section>

      {error && !data ? (
        <LoadError error={error} retry={refetch} />
      ) : !data ? (
        <LoadingRows rows={3} />
      ) : (
        <Section>
          <ul aria-label={plural(data.length, "person", "people")} className="flex flex-col">
            <AnimatePresence initial={false}>
              {data.map((person, index) => (
                <motion.li
                  key={person.email}
                  layout="position"
                  {...row(index)}
                  className="flex min-h-[4.75rem] items-center gap-4"
                >
                  {person.role === "owner" ? (
                    <Crown aria-hidden className="size-6 shrink-0 text-brand" />
                  ) : (
                    <UserRound aria-hidden className="size-6 shrink-0 text-brand" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[1.0625rem] font-medium">{person.email}</p>
                    <p className="text-[0.9375rem] text-muted-foreground">
                      {person.added_at
                        ? `Added ${formatDate(person.added_at)}`
                        : person.email === me.email
                          ? "Owner, that’s you"
                          : "Owner"}
                    </p>
                  </div>
                  {person.role === "admin" && (
                    <Button
                      variant="ghost"
                      className="-mr-4 px-4 font-normal text-muted-foreground"
                      aria-label={`Remove ${person.email}`}
                      onClick={() => setRemoving(person)}
                    >
                      <Trash2 /> <span className="max-sm:hidden">Remove</span>
                    </Button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </Section>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <AddPerson close={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          {removing && <RemovePerson person={removing} close={() => setRemoving(null)} />}
        </DialogContent>
      </Dialog>
    </Page>
  );
}

function useRefreshPeople() {
  const client = useQueryClient();
  return () => {
    for (const key of ["people", "audit"]) client.invalidateQueries({ queryKey: [key] });
  };
}

function AddPerson({ close }: { close: () => void }) {
  const [email, setEmail] = useState("");
  const refresh = useRefreshPeople();
  const add = useMutation({ mutationFn: () => api.addPerson(email.trim()), onSuccess: refresh });
  const person = add.data;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {person ? (
        <motion.div
          key="password"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={soft}
          className="flex min-w-0 flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle className="wrap-anywhere">Send {person.email} this password</DialogTitle>
            <DialogDescription>
              It’s only shown once. If it gets lost, remove them and add them again.
            </DialogDescription>
          </DialogHeader>
          <output className="rounded-xl border border-input bg-background px-4 py-4 text-center text-xl font-medium tracking-wide break-all select-all">
            {person.password}
          </output>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Done
            </Button>
            <Button
              autoFocus
              onClick={() =>
                copy(
                  `SEES Links login\nhttps://${SHORT_HOST}\nEmail: ${person.email}\nPassword: ${person.password}`,
                  "Login copied",
                )
              }
            >
              <Copy /> Copy login
            </Button>
          </DialogFooter>
        </motion.div>
      ) : (
        <motion.form
          key="email"
          noValidate
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate();
          }}
          className="flex min-w-0 flex-col gap-5"
        >
          <DialogHeader>
            <DialogTitle>Add person</DialogTitle>
            <DialogDescription>They’ll be able to make and change links.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="email">Their email</Label>
            <div className="relative">
              <Mail aria-hidden className="pointer-events-none absolute top-4 left-4 size-5 text-muted-foreground" />
              <Input
              className="pl-12"
              id="email"
              type="email"
              autoFocus
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              />
            </div>
          </div>
          <FormError error={add.error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <SubmitButton pending={add.isPending} icon={UserPlus}>Add</SubmitButton>
          </DialogFooter>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

function RemovePerson({ person, close }: { person: Person; close: () => void }) {
  const refresh = useRefreshPeople();
  const remove = useMutation({
    mutationFn: () => api.removePerson(person.email),
    onSuccess: () => {
      refresh();
      toast.success(`${person.email} no longer has access`);
      close();
    },
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Remove this person?</DialogTitle>
        <DialogDescription>
          {person.email} will be logged out right away. Their links keep working.
        </DialogDescription>
      </DialogHeader>
      <FormError error={remove.error} />
      <DialogFooter>
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
          variant="destructive"
        >
          <Trash2 /> Remove
        </Button>
      </DialogFooter>
    </>
  );
}
