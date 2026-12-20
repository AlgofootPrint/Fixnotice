import type { Metadata } from "next";
import { CaseApp } from "@/components/CaseApp";
import { Chrome, Footer } from "@/components/Chrome";
import { Mesh } from "@/components/ui/tenantable-kit";

export const metadata: Metadata = { title: "Build your own case file · Tenantable" };

export default function BuildPage() {
  return (
    <>
      <Chrome current="build" />
      <main id="main">
        <CaseApp variant="own" />
      </main>
      <Mesh />
      <Footer />
    </>
  );
}
