import { Analytics } from "@/components/analytics";
import { QuickCreate } from "@/components/link-dialogs";
import { Page, Section } from "@/components/page";

export function Overview() {
  return (
    <Page className="max-w-[60rem]">
      <Section>
        <QuickCreate />
      </Section>
      <Section className="mt-1 sm:mt-3">
        <h1 className="text-3xl sm:text-4xl">Overview</h1>
      </Section>
      <Section>
        <Analytics />
      </Section>
    </Page>
  );
}
