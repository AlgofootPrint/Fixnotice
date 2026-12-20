import { CaseApp } from "@/components/CaseApp";
import { Chrome, Footer } from "@/components/Chrome";
import { Mesh } from "@/components/ui/tenantable-kit";

export default function Home() {
  return (
    <>
      <Chrome current="case" />
      <main id="main" className="home">
        <CaseApp />
      </main>
      <Mesh />
      <Footer />
    </>
  );
}
