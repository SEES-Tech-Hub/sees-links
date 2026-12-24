import { Analytics, LiveNow } from "@/components/analytics";
import { QuickCreate } from "@/components/link-dialogs";
import { Page, Section } from "@/components/page";

export function Overview() {
  return (
    <Page className="max-w-[60rem]">
      <Section>
        <QuickCreate />
      </Section>
      <Section className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 sm:mt-3">
        <h1 className="text-4xl sm:text-[2.75rem]">Overview</h1>
        <LiveNow />
      </Section>
      <Section>
        <Analytics />
      </Section>
    </Page>
  );
}
