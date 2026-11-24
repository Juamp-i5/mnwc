import { Hero } from "@/components/hero";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex max-w-5xl flex-col p-5">
        <Hero />
      </main>
    </>
  );
}
